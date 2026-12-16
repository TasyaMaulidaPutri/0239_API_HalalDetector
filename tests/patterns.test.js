const test = require('node:test');
const assert = require('node:assert/strict');
const patterns = require('../src/utils/patterns');
const { cleanText } = require('../src/utils/validator');

const ok = (p, value) => assert.ok(patterns[p].regex.test(value), `${p} harus menerima "${value}"`);
const no = (p, value) => assert.ok(!patterns[p].regex.test(value), `${p} harus menolak "${value}"`);

test('nama orang', () => {
  ok('personName', 'Tasya Maulida Putri');
  ok('personName', "Nur'aini M.");
  no('personName', 'Tasya123');
  no('personName', 'Tasya 😊');
  no('personName', '<b>Tasya</b>');
  no('personName', '-Tasya');
});

test('nama produk, merek, kategori', () => {
  ok('productText', 'Indomie Goreng (Rendang)');
  ok('productText', 'Teh 100% Asli');
  no('productText', 'Permen {enak}');
  no('productText', 'Kopi ☕');
});

test('nama bahan', () => {
  ok('ingredientName', 'e120 (karmin)');
  ok('ingredientName', 'lesitin kedelai');
  no('ingredientName', 'susu#1');
  no('ingredientName', '<script>');
});

test('teks bebas (catatan)', () => {
  ok('freeText', 'Alergi berat!\nJangan beli lagi, cek label: "susu".');
  no('freeText', 'Enak 👍');
  no('freeText', 'a < b');
  no('freeText', 'path\\to');
});

test('cleanText membuang simbol dari teks OCR', () => {
  assert.equal(cleanText('Gula®, garam™ 😊 <ok>'), 'Gula , garam ok');
});
