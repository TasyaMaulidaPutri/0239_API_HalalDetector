const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeIngredients } = require('../src/utils/normalizeIngredients');
const { computeOverallStatus } = require('../src/utils/overallStatus');

test('membuang label, angka, persentase, dan memisahkan per koma', () => {
  const result = normalizeIngredients('Komposisi: Gula 25%, Tepung Terigu (12,5%), Garam.');
  assert.deepEqual(result, ['gula', 'tepung terigu', 'garam']);
});

test('menyamakan alias bahan (gelatine -> gelatin)', () => {
  assert.deepEqual(normalizeIngredients('Gelatine, MSG'), ['gelatin', 'monosodium glutamat']);
});

test('kode aditif E-number dan INS tetap dipertahankan', () => {
  const result = normalizeIngredients('Pewarna E120, pengemulsi (E 471), penguat rasa INS 621, E-150d');
  assert.deepEqual(result, ['pewarna e120', 'pengemulsi', 'e471', 'penguat rasa ins 621', 'e150d']);
});

test('isi tanda kurung menjadi bahan tersendiri dan duplikat dibuang', () => {
  const result = normalizeIngredients('Pengemulsi (lesitin kedelai), gula, GULA');
  assert.deepEqual(result, ['pengemulsi', 'lesitin kedelai', 'gula']);
});

test('kata "dan" ikut memisahkan bahan', () => {
  assert.deepEqual(normalizeIngredients('air, gula dan garam'), ['air', 'gula', 'garam']);
});

test('teks kosong menghasilkan array kosong', () => {
  assert.deepEqual(normalizeIngredients('  123, 45%  '), []);
});

test('status keseluruhan mengikuti REQ-SCAN-10', () => {
  assert.equal(computeOverallStatus(['halal', 'haram', 'syubhat']), 'haram');
  assert.equal(computeOverallStatus(['halal', 'tidak_dikenal']), 'syubhat');
  assert.equal(computeOverallStatus(['halal', 'syubhat']), 'syubhat');
  assert.equal(computeOverallStatus(['halal', 'halal']), 'halal');
});
