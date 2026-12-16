const pool = require('../config/db');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/response');
const { Validator, parseId, parsePagination, escapeLike } = require('../utils/validator');
const { computeOverallStatus } = require('../utils/overallStatus');
const patterns = require('../utils/patterns');

const DETAIL_STATUSES = ['halal', 'haram', 'syubhat', 'tidak_dikenal'];
const OVERALL_STATUSES = ['halal', 'haram', 'syubhat'];
const MAX_DETAILS = 60;

const LIST_COLUMNS = `id, product_name, brand, category, image_path, overall_status,
  is_favorite, note, scanned_at`;

/** Mengambil satu riwayat milik user; 404 bila tidak ada atau milik user lain (REQ-HIST-7). */
async function findOwnedScan(scanId, userId, conn = pool) {
  const [rows] = await conn.query(
    'SELECT * FROM scan_history WHERE id = ? AND user_id = ?',
    [scanId, userId],
  );
  if (rows.length === 0) throw ApiError.notFound('Riwayat scan tidak ditemukan');
  return rows[0];
}

async function getDetails(scanId, conn = pool) {
  const [rows] = await conn.query(
    `SELECT id, ingredient_name, status, explanation, is_avoided, avoid_reason
       FROM scan_detail WHERE scan_id = ? ORDER BY id`,
    [scanId],
  );
  return rows;
}

function validateDetails(rawDetails, errors) {
  if (!Array.isArray(rawDetails) || rawDetails.length === 0) {
    errors.details = 'Detail bahan wajib diisi minimal 1 bahan';
    return [];
  }
  if (rawDetails.length > MAX_DETAILS) {
    errors.details = `Detail bahan maksimal ${MAX_DETAILS} bahan`;
    return [];
  }

  const details = [];
  rawDetails.forEach((raw, i) => {
    const v = new Validator(raw);
    const item = {
      ingredient_name: v.string('ingredient_name', { label: 'Nama bahan', required: true, max: 150, pattern: patterns.ingredientName }),
      status: v.oneOf('status', DETAIL_STATUSES, { label: 'Status bahan', required: true }),
      explanation: v.text('explanation', { label: 'Penjelasan', max: 2000, clean: true }) ?? null,
      is_avoided: v.boolean('is_avoided', { label: 'is_avoided' }) ?? false,
      avoid_reason: v.string('avoid_reason', { label: 'Alasan', max: 255, nullable: true, pattern: patterns.freeText }) ?? null,
    };
    if (!item.is_avoided) item.avoid_reason = null;
    for (const [field, message] of Object.entries(v.errors)) {
      errors[`details[${i}].${field}`] = message;
    }
    details.push(item);
  });
  return details;
}

/**
 * POST /scans — menyimpan hasil analisis ke riwayat (REQ-SCAN-14, REQ-HIST-1, 2).
 * Status keseluruhan dihitung ulang di server dari detail bahan (REQ-SCAN-10).
 */
async function create(req, res) {
  const v = new Validator(req.body);
  const data = {
    product_name: v.string('product_name', { label: 'Nama produk', max: 150, nullable: true, pattern: patterns.productText }) ?? null,
    brand: v.string('brand', { label: 'Merek', max: 100, nullable: true, pattern: patterns.productText }) ?? null,
    category: v.string('category', { label: 'Kategori', max: 100, nullable: true, pattern: patterns.productText }) ?? null,
    image_path: v.string('image_path', { label: 'Lokasi foto', required: true, max: 255, pattern: patterns.filePath }),
    ocr_text: v.text('ocr_text', { label: 'Teks OCR', required: true, max: 5000, clean: true }),
    note: v.text('note', { label: 'Catatan', max: 2000, pattern: patterns.freeText }) ?? null,
    is_favorite: v.boolean('is_favorite', { label: 'is_favorite' }) ?? false,
  };
  const details = validateDetails(req.body?.details, v.errors);
  v.check();

  const overallStatus = computeOverallStatus(details.map((d) => d.status));

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      `INSERT INTO scan_history
         (user_id, product_name, brand, category, image_path, ocr_text, overall_status, is_favorite, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, data.product_name, data.brand, data.category, data.image_path,
        data.ocr_text, overallStatus, data.is_favorite, data.note],
    );
    const scanId = result.insertId;

    await conn.query(
      `INSERT INTO scan_detail (scan_id, ingredient_name, status, explanation, is_avoided, avoid_reason)
       VALUES ?`,
      [details.map((d) => [scanId, d.ingredient_name, d.status, d.explanation, d.is_avoided, d.avoid_reason])],
    );
    await conn.commit();

    const scan = await findOwnedScan(scanId, req.user.id);
    scan.details = await getDetails(scanId);
    return created(res, scan, 'Hasil scan berhasil disimpan ke riwayat');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/**
 * GET /scans — daftar riwayat milik user, terbaru dulu (REQ-HIST-3, 6; REQ-FAV-2, 5).
 * Query: search (nama produk/merek), status, favorite=true, page, limit
 */
async function list(req, res) {
  const { page, limit, offset } = parsePagination(req.query);
  const where = ['user_id = ?'];
  const params = [req.user.id];

  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    where.push('(product_name LIKE ? OR brand LIKE ?)');
    params.push(pattern, pattern);
  }

  if (req.query.status !== undefined && req.query.status !== '') {
    const status = String(req.query.status).toLowerCase();
    if (!OVERALL_STATUSES.includes(status)) {
      throw ApiError.badRequest(`status harus salah satu dari: ${OVERALL_STATUSES.join(', ')}`);
    }
    where.push('overall_status = ?');
    params.push(status);
  }

  if (req.query.favorite === 'true') where.push('is_favorite = TRUE');
  else if (req.query.favorite === 'false') where.push('is_favorite = FALSE');

  const whereSql = where.join(' AND ');
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM scan_history WHERE ${whereSql}`,
    params,
  );
  const [rows] = await pool.query(
    `SELECT ${LIST_COLUMNS} FROM scan_history WHERE ${whereSql}
      ORDER BY scanned_at DESC, id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  return ok(res, rows, 'Berhasil', {
    page,
    limit,
    total,
    total_pages: Math.ceil(total / limit),
  });
}

/** GET /scans/:id — detail riwayat beserta hasil per bahan */
async function detail(req, res) {
  const scanId = parseId(req.params.id, 'ID riwayat');
  const scan = await findOwnedScan(scanId, req.user.id);
  scan.details = await getDetails(scanId);
  return ok(res, scan);
}

/**
 * PATCH /scans/:id — ubah nama produk, merek, kategori, catatan, dan/atau favorit
 * (REQ-HIST-4; REQ-FAV-1, 3, 4, 6). Hanya field yang dikirim yang diubah.
 */
async function update(req, res) {
  const scanId = parseId(req.params.id, 'ID riwayat');
  await findOwnedScan(scanId, req.user.id);

  const v = new Validator(req.body);
  const changes = {
    product_name: v.string('product_name', { label: 'Nama produk', max: 150, nullable: true, pattern: patterns.productText }),
    brand: v.string('brand', { label: 'Merek', max: 100, nullable: true, pattern: patterns.productText }),
    category: v.string('category', { label: 'Kategori', max: 100, nullable: true, pattern: patterns.productText }),
    note: v.text('note', { label: 'Catatan', max: 2000, pattern: patterns.freeText }),
    is_favorite: v.boolean('is_favorite', { label: 'is_favorite' }),
  };
  v.check();

  const fields = Object.entries(changes).filter(([, value]) => value !== undefined);
  if (fields.length === 0) {
    throw ApiError.badRequest(
      'Tidak ada data yang diubah. Field yang bisa diubah: product_name, brand, category, note, is_favorite',
    );
  }

  await pool.query(
    `UPDATE scan_history SET ${fields.map(([key]) => `${key} = ?`).join(', ')}
      WHERE id = ? AND user_id = ?`,
    [...fields.map(([, value]) => value), scanId, req.user.id],
  );

  const scan = await findOwnedScan(scanId, req.user.id);
  scan.details = await getDetails(scanId);
  return ok(res, scan, 'Riwayat scan berhasil diperbarui');
}

/** DELETE /scans/:id — hapus satu riwayat (detail ikut terhapus lewat ON DELETE CASCADE) */
async function remove(req, res) {
  const scanId = parseId(req.params.id, 'ID riwayat');
  const [result] = await pool.query(
    'DELETE FROM scan_history WHERE id = ? AND user_id = ?',
    [scanId, req.user.id],
  );
  if (result.affectedRows === 0) throw ApiError.notFound('Riwayat scan tidak ditemukan');
  return ok(res, { id: scanId }, 'Riwayat scan berhasil dihapus');
}

/** POST /scans/bulk-delete — hapus banyak riwayat sekaligus (REQ-HIST-5). Body: { "ids": [1, 2, 3] } */
async function bulkRemove(req, res) {
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || ids.length === 0) {
    throw ApiError.badRequest('ids wajib berupa array berisi minimal 1 ID');
  }
  if (ids.length > 100) throw ApiError.badRequest('Maksimal 100 riwayat sekali hapus');
  const cleanIds = [...new Set(ids.map((id) => parseId(id, 'ID riwayat')))];

  const [result] = await pool.query(
    'DELETE FROM scan_history WHERE user_id = ? AND id IN (?)',
    [req.user.id, cleanIds],
  );
  return ok(res, { deleted: result.affectedRows }, `${result.affectedRows} riwayat scan berhasil dihapus`);
}

module.exports = { create, list, detail, update, remove, bulkRemove };
