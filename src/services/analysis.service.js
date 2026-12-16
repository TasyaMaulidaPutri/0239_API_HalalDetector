const pool = require('../config/db');
const { normalizeIngredients } = require('../utils/normalizeIngredients');
const { computeOverallStatus } = require('../utils/overallStatus');
const { cleanText } = require('../utils/validator');
const geminiService = require('./gemini.service');

const DISCLAIMER =
  'Hasil analisis ini dibuat oleh AI dan bukan fatwa. Selalu periksa logo halal resmi (BPJPH/MUI) pada kemasan produk.';

const E_CODE = /^(e\d{3,4}[a-z]?|ins \d{3,4}[a-z]?)$/;

async function getActiveAvoided(userId) {
  const [rows] = await pool.query(
    'SELECT name, reason, note FROM avoided_ingredient WHERE user_id = ? AND is_active = TRUE',
    [userId],
  );
  return rows;
}

/**
 * Alur analisis (SRS 3.2.2 langkah 6-8):
 * normalisasi -> ambil bahan dihindari aktif -> Gemini -> status keseluruhan.
 * Hasil TIDAK disimpan; penyimpanan dilakukan lewat POST /scans bila pengguna memilih simpan.
 */
async function analyze(userId, ocrText) {
  const names = normalizeIngredients(ocrText);
  if (names.length === 0) {
    return null;
  }

  const avoided = await getActiveAvoided(userId);
  const aiItems = await geminiService.analyzeIngredients(names, avoided);

  // Cocokkan jawaban AI dengan urutan input; bahan yang terlewat dianggap tidak dikenal.
  const byIndex = new Map();
  for (const item of aiItems) {
    if (Number.isInteger(item?.index) && !byIndex.has(item.index)) byIndex.set(item.index, item);
  }

  const ingredients = names.map((name, index) => {
    const ai = byIndex.get(index) || {};
    const status = geminiService.STATUSES.includes(ai.status) ? ai.status : 'tidak_dikenal';
    // Jawaban AI juga dirapikan agar lolos validasi karakter saat disimpan ke riwayat.
    const resolved = typeof ai.resolved_name === 'string'
      ? ai.resolved_name.replace(/[^\p{L}\p{M}\p{N}\s.,'-]/gu, ' ').replace(/\s+/g, ' ').trim()
      : '';
    const explanation = typeof ai.explanation === 'string' ? cleanText(ai.explanation) : '';
    const avoidReason = typeof ai.avoid_reason === 'string' ? cleanText(ai.avoid_reason) : '';
    const isAvoided = ai.is_avoided === true;

    return {
      // Kode aditif ditampilkan bersama nama bahannya, mis. "e120 (karmin)" (REQ-SCAN-6)
      ingredient_name: E_CODE.test(name) && resolved ? `${name} (${resolved.toLowerCase()})`.slice(0, 150) : name,
      status,
      needs_verification: status === 'syubhat' || status === 'tidak_dikenal', // REQ-SCAN-9
      explanation: explanation || 'Bahan ini tidak berhasil dianalisis, perlu verifikasi manual.',
      is_avoided: isAvoided,
      avoid_reason: isAvoided && avoidReason ? avoidReason.slice(0, 255) : null,
    };
  });

  return {
    overall_status: computeOverallStatus(ingredients.map((i) => i.status)),
    has_avoided: ingredients.some((i) => i.is_avoided), // untuk peringatan terpisah (REQ-SCAN-17)
    ingredients,
    disclaimer: DISCLAIMER, // REQ-SCAN-11
  };
}

module.exports = { analyze, DISCLAIMER };
