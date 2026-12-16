const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/response');
const { Validator } = require('../utils/validator');
const analysisService = require('../services/analysis.service');

/**
 * POST /analyze
 * Body: { "ocr_text": "Komposisi: gula, tepung terigu, gelatin, E471" }
 * Menganalisis bahan tanpa menyimpan ke riwayat.
 */
async function analyze(req, res) {
  const v = new Validator(req.body);
  const ocrText = v.text('ocr_text', { label: 'Teks komposisi', required: true, max: 5000, clean: true });
  v.check();

  const result = await analysisService.analyze(req.user.id, ocrText);
  if (!result) {
    throw ApiError.badRequest('Tidak ada nama bahan yang bisa dibaca dari teks komposisi');
  }
  return ok(res, result, 'Analisis selesai');
}

module.exports = { analyze };
