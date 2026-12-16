const ApiError = require('../utils/ApiError');
const { nodeEnv } = require('../config/env');

function notFound(req, res, next) {
  next(ApiError.notFound(`Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Body JSON rusak (dari express.json)
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Format JSON tidak valid' });
  }

  if (err instanceof ApiError) {
    const body = { success: false, message: err.message };
    if (err.errors) body.errors = err.errors;
    return res.status(err.statusCode).json(body);
  }

  // Pelanggaran UNIQUE yang lolos dari pengecekan (mis. dua request bersamaan)
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ success: false, message: 'Data sudah ada' });
  }

  // Error tak terduga: catat di server, jangan bocorkan detail ke klien.
  console.error(err);
  const body = { success: false, message: 'Terjadi kesalahan pada server' };
  if (nodeEnv === 'development') body.detail = err.message;
  return res.status(500).json(body);
}

module.exports = { notFound, errorHandler };
