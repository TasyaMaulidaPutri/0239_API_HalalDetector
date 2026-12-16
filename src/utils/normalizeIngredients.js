/**
 * Normalisasi teks komposisi hasil OCR menjadi daftar nama bahan (REQ-SCAN-5):
 *   (a) huruf kecil semua
 *   (b) hapus angka, persentase, tanda kurung, dan tanda baca yang tidak perlu
 *       (kode aditif seperti E120 / INS 471 tetap dipertahankan, REQ-SCAN-6)
 *   (c) rapikan spasi berlebih
 *   (d) pisahkan per bahan berdasarkan koma
 *   (e) samakan alias/sinonim (mis. gelatine -> gelatin)
 */

// Kata pembuka label yang bukan nama bahan
const LABEL_PREFIX = /^\s*(komposisi|bahan[- ]bahan|bahan|ingredients?|kandungan)\s*[:\-]?\s*/i;

// Alias/sinonim -> nama baku. Tambahkan sesuai kebutuhan.
const ALIASES = {
  gelatine: 'gelatin',
  gelatina: 'gelatin',
  'vetsin': 'monosodium glutamat',
  msg: 'monosodium glutamat',
  'monosodium glutamate': 'monosodium glutamat',
  'mono sodium glutamat': 'monosodium glutamat',
  lecithin: 'lesitin',
  'soy lecithin': 'lesitin kedelai',
  'soya lecithin': 'lesitin kedelai',
  'lesitin soya': 'lesitin kedelai',
  sugar: 'gula',
  salt: 'garam',
  water: 'air',
  'air mineral': 'air',
  wheat: 'gandum',
  'wheat flour': 'tepung terigu',
  'tepung gandum': 'tepung terigu',
  milk: 'susu',
  'skim milk': 'susu skim',
  'milk powder': 'susu bubuk',
  'whey powder': 'whey',
  alcohol: 'alkohol',
  ethanol: 'alkohol',
  etanol: 'alkohol',
  'rum': 'rum',
  lard: 'lemak babi',
  pork: 'daging babi',
  'vegetable oil': 'minyak nabati',
  'palm oil': 'minyak sawit',
  'minyak kelapa sawit': 'minyak sawit',
  shortening: 'lemak nabati',
  emulsifier: 'pengemulsi',
  'flavour': 'perisa',
  flavor: 'perisa',
  'perisa artifisial': 'perisa sintetik',
  'perisa identik alami': 'perisa identik alami',
};

const MAX_INGREDIENTS = 60;
const MAX_LENGTH = 150;

// E-number: E120, E 471, E-150d, E322(i)  |  INS: INS 471, INS471
const E_NUMBER = /\b(e|ins)\s*-?\s*(\d{3,4})\s*([a-z])?\b/gi;

function normalizeItem(item) {
  let text = item.toLowerCase();

  // Lindungi kode aditif agar angkanya tidak ikut terhapus.
  const codes = [];
  text = text.replace(E_NUMBER, (_, prefix, num, suffix = '') => {
    codes.push(`${prefix.toLowerCase() === 'ins' ? 'ins ' : 'e'}${num}${suffix}`);
    // penanda tanpa angka, mis. "__codea__", agar tidak ikut terhapus
    return ` __code${String.fromCharCode(97 + codes.length - 1)}__ `;
  });

  text = text
    .replace(/\d+([.,]\d+)?\s*%/g, ' ') // persentase: 12%, 0,5 %
    .replace(/\d+([.,]\d+)?/g, ' ') // angka lainnya
    .replace(/[^a-zÀ-ɏ_\s-]/g, ' ') // tanda baca & simbol
    .replace(/(^|\s)-+|-+(\s|$)/g, ' ') // tanda hubung di awal/akhir kata
    .replace(/\s+/g, ' ')
    .trim();

  text = text
    .replace(/__code([a-z])__/g, (_, ch) => codes[ch.charCodeAt(0) - 97])
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return ALIASES[text] || text;
}

/**
 * @param {string} rawText teks komposisi (sudah dikoreksi pengguna)
 * @returns {string[]} daftar bahan unik, urut sesuai label
 */
function normalizeIngredients(rawText) {
  if (typeof rawText !== 'string') return [];

  const text = rawText
    .replace(/\r?\n/g, ' ')
    .replace(LABEL_PREFIX, '')
    // isi tanda kurung diperlakukan sebagai bahan tersendiri:
    // "pengemulsi (lesitin kedelai)" -> "pengemulsi, lesitin kedelai"
    .replace(/[([{]/g, ',')
    .replace(/[)\]}]/g, ',')
    .replace(/[;•·|]/g, ',')
    // "gula dan garam" / "sugar and salt" -> dipisah juga
    .replace(/\s+(dan|and|&)\s+/gi, ',');

  const seen = new Set();
  const result = [];
  for (const part of text.split(',')) {
    const name = normalizeItem(part).slice(0, MAX_LENGTH).trim();
    if (name.length < 2 || seen.has(name)) continue;
    seen.add(name);
    result.push(name);
    if (result.length >= MAX_INGREDIENTS) break;
  }
  return result;
}

module.exports = { normalizeIngredients, normalizeItem, MAX_INGREDIENTS };
