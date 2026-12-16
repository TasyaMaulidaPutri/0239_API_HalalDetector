/**
 * Format respons yang seragam untuk semua endpoint:
 * { success: true, message: "...", data: ..., meta?: ... }
 */
function ok(res, data, message = 'Berhasil', meta = undefined) {
  const body = { success: true, message, data };
  if (meta) body.meta = meta;
  return res.status(200).json(body);
}

function created(res, data, message = 'Data berhasil dibuat') {
  return res.status(201).json({ success: true, message, data });
}

module.exports = { ok, created };
