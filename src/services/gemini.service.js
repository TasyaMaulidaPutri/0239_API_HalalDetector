const { GoogleGenAI } = require('@google/genai');
const { gemini } = require('../config/env');
const ApiError = require('../utils/ApiError');

const STATUSES = ['halal', 'haram', 'syubhat', 'tidak_dikenal'];

// Skema JSON yang wajib diikuti oleh jawaban Gemini (structured output).
const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'integer', description: 'Nomor urut bahan sesuai input (mulai dari 0)' },
          name: { type: 'string', description: 'Nama bahan persis seperti input' },
          resolved_name: {
            type: 'string',
            description: 'Nama bahan sebenarnya bila input berupa kode aditif (E-number/INS), selain itu kosong',
          },
          status: { type: 'string', enum: STATUSES },
          explanation: { type: 'string', description: 'Penjelasan singkat (1-2 kalimat) dalam bahasa Indonesia' },
          is_avoided: { type: 'boolean' },
          avoid_reason: {
            type: 'string',
            description: 'Alasan bahan ditandai sebagai bahan dihindari; kosong bila is_avoided false',
          },
        },
        required: ['index', 'name', 'status', 'explanation', 'is_avoided'],
      },
    },
  },
  required: ['ingredients'],
};

const SYSTEM_INSTRUCTION = `Kamu adalah asisten analisis kehalalan bahan makanan, minuman, dan kosmetik untuk konsumen Muslim di Indonesia.
Tugasmu menilai setiap bahan pada daftar yang diberikan.

Aturan status:
- "halal": bahan jelas halal (nabati, mineral, sintetis tanpa unsur hewani/alkohol, atau hewani dari sumber halal yang jelas).
- "haram": bahan jelas haram (babi dan turunannya, darah, khamr atau bahan dari minuman keras, bangkai).
Bila ada fatwa MUI yang relevan, ikuti fatwa tersebut.
- "syubhat": bahan yang bisa berasal dari sumber halal maupun haram dan sumbernya tidak disebutkan (mis. gelatin, pengemulsi E471, perisa, whey dengan enzim tidak jelas, gliserin).
- "tidak_dikenal": nama tidak dikenali, kemungkinan salah baca OCR, atau bukan nama bahan.
Jika ragu antara halal dan syubhat, pilih "syubhat". Jangan mengarang informasi.

Kode aditif (E-number atau INS, mis. e120, e471, ins 621) harus kamu kenali dan isi "resolved_name" dengan nama bahannya dalam bahasa Indonesia.

Bahan dihindari:
Pengguna punya daftar bahan yang ingin dihindari (alergi atau pilihan pribadi). Tandai is_avoided = true bila bahan tersebut SAMA dengan, atau MERUPAKAN TURUNAN/BENTUK LAIN dari salah satu bahan dihindari, walaupun namanya berbeda (contoh: whey, kasein, laktosa adalah turunan susu; e621 adalah MSG). Isi avoid_reason dengan penjelasan singkat, misalnya "Turunan susu (alergi)". Penandaan ini TIDAK memengaruhi status halal.

Kembalikan tepat satu objek untuk setiap bahan input, dengan "index" dan "name" yang sama persis dengan input.`;

let client = null;
function getClient() {
  if (!gemini.apiKey) {
    throw new ApiError(503, 'Layanan analisis belum dikonfigurasi (GEMINI_API_KEY kosong)');
  }
  if (!client) client = new GoogleGenAI({ apiKey: gemini.apiKey });
  return client;
}

function buildPrompt(ingredients, avoided) {
  const ingredientList = ingredients.map((name, index) => ({ index, name }));
  const avoidedList = avoided.length > 0
    ? avoided.map((a) => ({ name: a.name, reason: a.reason, note: a.note || undefined }))
    : 'Tidak ada';

  return `Daftar bahan (JSON):
${JSON.stringify(ingredientList)}

Daftar bahan dihindari milik pengguna (JSON):
${JSON.stringify(avoidedList)}`;
}

/**
 * Mengirim daftar bahan + bahan dihindari aktif ke Gemini dan
 * mengembalikan hasil analisis mentah per bahan (REQ-SCAN-9, 15, 16).
 *
 * @param {string[]} ingredients daftar bahan hasil normalisasi
 * @param {{name:string, reason:string, note?:string}[]} avoided bahan dihindari yang aktif
 */
async function analyzeIngredients(ingredients, avoided) {
  const ai = getClient();

  let response;
  try {
    response = await ai.models.generateContent({
      model: gemini.model,
      contents: buildPrompt(ingredients, avoided),
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseJsonSchema: RESPONSE_SCHEMA,
        temperature: 0.2,
        abortSignal: AbortSignal.timeout(gemini.timeoutMs),
      },
    });
  } catch (err) {
    console.error('[gemini] gagal memanggil API:', err.message);
    throw new ApiError(502, 'Layanan analisis AI sedang tidak dapat dijangkau, coba lagi nanti');
  }

  let parsed;
  try {
    parsed = JSON.parse(response.text);
  } catch (err) {
    console.error('[gemini] respons bukan JSON valid:', response.text);
    throw new ApiError(502, 'Respons layanan analisis AI tidak valid, coba lagi');
  }

  return Array.isArray(parsed?.ingredients) ? parsed.ingredients : [];
}

module.exports = { analyzeIngredients, STATUSES };
