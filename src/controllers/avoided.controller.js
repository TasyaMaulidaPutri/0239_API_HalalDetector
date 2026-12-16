const pool = require('../config/db');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/response');
const { Validator, parseId, parsePagination, escapeLike } = require('../utils/validator');
const patterns = require('../utils/patterns');

const REASONS = ['alergi', 'pribadi', 'lainnya'];
const DUPLICATE_MESSAGE = 'Bahan ini sudah ada di daftar bahan dihindari';

async function findOwned(id, userId) {
  const [rows] = await pool.query(
    'SELECT * FROM avoided_ingredient WHERE id = ? AND user_id = ?',
    [id, userId],
  );
  if (rows.length === 0) throw ApiError.notFound('Bahan dihindari tidak ditemukan');
  return rows[0];
}

// Nama disimpan huruf kecil agar pengecekan duplikat konsisten (REQ-AVOID-7).
function readName(v, required) {
  const name = v.string('name', { label: 'Nama bahan', required, max: 150, pattern: patterns.ingredientName });
  return name ? name.toLowerCase() : name;
}

async function ensureUnique(userId, name, exceptId = 0) {
  const [rows] = await pool.query(
    'SELECT id FROM avoided_ingredient WHERE user_id = ? AND name = ? AND id <> ?',
    [userId, name, exceptId],
  );
  if (rows.length > 0) throw ApiError.conflict(DUPLICATE_MESSAGE);
}

function rethrowDuplicate(err) {
  if (err.code === 'ER_DUP_ENTRY') throw ApiError.conflict(DUPLICATE_MESSAGE);
  throw err;
}

/**
 * GET /avoided-ingredients — daftar milik user (REQ-AVOID-2, 6, 9)
 * Query: search (nama bahan), active=true|false, page, limit (default 20 per halaman)
 */
async function list(req, res) {
  const where = ['user_id = ?'];
  const params = [req.user.id];

  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  if (search) {
    where.push('name LIKE ?');
    params.push(`%${escapeLike(search.toLowerCase())}%`);
  }
  if (req.query.active === 'true') where.push('is_active = TRUE');
  else if (req.query.active === 'false') where.push('is_active = FALSE');

  const { page, limit, offset } = parsePagination(req.query);
  const whereSql = where.join(' AND ');
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM avoided_ingredient WHERE ${whereSql}`,
    params,
  );
  const [rows] = await pool.query(
    `SELECT * FROM avoided_ingredient WHERE ${whereSql}
      ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  return ok(res, rows, 'Berhasil', { page, limit, total, total_pages: Math.ceil(total / limit) });
}

/** GET /avoided-ingredients/:id */
async function detail(req, res) {
  const id = parseId(req.params.id, 'ID bahan');
  return ok(res, await findOwned(id, req.user.id));
}

/**
 * POST /avoided-ingredients (REQ-AVOID-1, 7; REQ-SCAN-18)
 * Body: { "name": "susu", "reason": "alergi", "note": "opsional" }
 */
async function create(req, res) {
  const v = new Validator(req.body);
  const name = readName(v, true);
  const reason = v.oneOf('reason', REASONS, { label: 'Alasan', required: true });
  const note = v.text('note', { label: 'Catatan', max: 2000, pattern: patterns.freeText }) ?? null;
  v.check();

  await ensureUnique(req.user.id, name);
  const [result] = await pool
    .query(
      'INSERT INTO avoided_ingredient (user_id, name, reason, note) VALUES (?, ?, ?, ?)',
      [req.user.id, name, reason, note],
    )
    .catch(rethrowDuplicate);

  return created(res, await findOwned(result.insertId, req.user.id), 'Bahan berhasil ditambahkan');
}

/**
 * PATCH /avoided-ingredients/:id — ubah nama, alasan, catatan, atau status aktif
 * (REQ-AVOID-3, 4). Hanya field yang dikirim yang diubah.
 */
async function update(req, res) {
  const id = parseId(req.params.id, 'ID bahan');
  await findOwned(id, req.user.id);

  const v = new Validator(req.body);
  const changes = {
    name: readName(v, false),
    reason: v.oneOf('reason', REASONS, { label: 'Alasan' }),
    note: v.text('note', { label: 'Catatan', max: 2000, pattern: patterns.freeText }),
    is_active: v.boolean('is_active', { label: 'is_active' }),
  };
  if (v.has('name') && !changes.name) v.errors.name = 'Nama bahan tidak boleh kosong';
  v.check();

  const fields = Object.entries(changes).filter(([, value]) => value !== undefined);
  if (fields.length === 0) {
    throw ApiError.badRequest('Tidak ada data yang diubah. Field yang bisa diubah: name, reason, note, is_active');
  }
  if (changes.name) await ensureUnique(req.user.id, changes.name, id);

  await pool
    .query(
      `UPDATE avoided_ingredient SET ${fields.map(([key]) => `${key} = ?`).join(', ')}
        WHERE id = ? AND user_id = ?`,
      [...fields.map(([, value]) => value), id, req.user.id],
    )
    .catch(rethrowDuplicate);

  return ok(res, await findOwned(id, req.user.id), 'Bahan berhasil diperbarui');
}

/** DELETE /avoided-ingredients/:id (REQ-AVOID-5; konfirmasi dilakukan di aplikasi) */
async function remove(req, res) {
  const id = parseId(req.params.id, 'ID bahan');
  const [result] = await pool.query(
    'DELETE FROM avoided_ingredient WHERE id = ? AND user_id = ?',
    [id, req.user.id],
  );
  if (result.affectedRows === 0) throw ApiError.notFound('Bahan dihindari tidak ditemukan');
  return ok(res, { id }, 'Bahan berhasil dihapus');
}

module.exports = { list, detail, create, update, remove };
