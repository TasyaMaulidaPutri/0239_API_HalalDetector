/**
 * Status keseluruhan produk (REQ-SCAN-10):
 * ada HARAM -> haram; ada SYUBHAT / TIDAK DIKENAL -> syubhat; selain itu halal.
 */
function computeOverallStatus(statuses) {
  if (statuses.includes('haram')) return 'haram';
  if (statuses.some((s) => s === 'syubhat' || s === 'tidak_dikenal')) return 'syubhat';
  return 'halal';
}

module.exports = { computeOverallStatus };
