const ApiError = require('./ApiError');

/**
 * Membuang karakter kontrol, emoji, dan simbol aneh dari teks hasil OCR.
 * Teks OCR tidak ditolak karena kamera sering salah membaca simbol (mis. ® atau ©),
 * jadi karakter tersebut cukup dibuang.
 */
function cleanText(text) {
  return text
    .replace(/[^\p{L}\p{M}\p{N}\s.,:;!?'"()[\]/%&+=*#@_-]/gu, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * Validasi sederhana untuk body request.
 * Setiap fungsi mengembalikan nilai yang sudah dirapikan, dan mencatat
 * pesan error ke objek `errors` (key = nama field) bila tidak valid.
 */
class Validator {
  constructor(source) {
    this.source = source || {};
    this.errors = {};
  }

  has(field) {
    return this.source[field] !== undefined;
  }

  string(field, { label = field, required = false, max, min, nullable = false, pattern } = {}) {
    const raw = this.source[field];
    if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) {
      if (required) this.errors[field] = `${label} wajib diisi`;
      // undefined = field tidak dikirim; null = field sengaja dikosongkan
      if (raw === undefined) return undefined;
      return nullable ? null : undefined;
    }
    if (typeof raw !== 'string') {
      this.errors[field] = `${label} harus berupa teks`;
      return undefined;
    }
    const value = raw.trim().replace(/\s+/g, ' ');
    if (min && value.length < min) this.errors[field] = `${label} minimal ${min} karakter`;
    else if (max && value.length > max) this.errors[field] = `${label} maksimal ${max} karakter`;
    else if (pattern && !pattern.regex.test(value)) this.errors[field] = `${label} ${pattern.message}`;
    return value;
  }

  // Teks panjang (mis. hasil OCR, catatan): spasi dan baris baru dibiarkan.
  // pattern -> tolak bila ada karakter tidak diizinkan; clean -> buang karakter tersebut.
  text(field, { label = field, required = false, max = 10000, pattern, clean = false } = {}) {
    const raw = this.source[field];
    if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) {
      if (required) this.errors[field] = `${label} wajib diisi`;
      return raw === undefined ? undefined : null;
    }
    if (typeof raw !== 'string') {
      this.errors[field] = `${label} harus berupa teks`;
      return undefined;
    }
    let value = raw.trim();
    if (clean) value = cleanText(value);
    if (value.length > max) this.errors[field] = `${label} maksimal ${max} karakter`;
    else if (pattern && !pattern.regex.test(value)) this.errors[field] = `${label} ${pattern.message}`;
    if (!value) {
      if (required) this.errors[field] = `${label} wajib diisi`;
      return null;
    }
    return value;
  }

  email(field, { label = 'Email', required = true } = {}) {
    const value = this.string(field, { label, required, max: 150 });
    if (value && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(value)) {
      this.errors[field] = `Format ${label.toLowerCase()} tidak valid`;
    }
    return value ? value.toLowerCase() : value;
  }

  boolean(field, { label = field, required = false } = {}) {
    const raw = this.source[field];
    if (raw === undefined || raw === null) {
      if (required) this.errors[field] = `${label} wajib diisi`;
      return undefined;
    }
    if (typeof raw !== 'boolean') {
      this.errors[field] = `${label} harus bernilai true atau false`;
      return undefined;
    }
    return raw;
  }

  oneOf(field, allowed, { label = field, required = false } = {}) {
    const raw = this.source[field];
    if (raw === undefined || raw === null || raw === '') {
      if (required) this.errors[field] = `${label} wajib diisi`;
      return undefined;
    }
    const value = String(raw).trim().toLowerCase();
    if (!allowed.includes(value)) {
      this.errors[field] = `${label} harus salah satu dari: ${allowed.join(', ')}`;
      return undefined;
    }
    return value;
  }

  // Melempar 400 bila ada field yang tidak valid.
  check(message = 'Data yang dikirim tidak valid') {
    if (Object.keys(this.errors).length > 0) {
      throw ApiError.badRequest(message, this.errors);
    }
  }
}

function parseId(value, label = 'ID') {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw ApiError.badRequest(`${label} tidak valid`);
  }
  return id;
}

function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  return { page, limit, offset: (page - 1) * limit };
}

// Agar karakter % dan _ dari input pencarian tidak dianggap wildcard oleh LIKE.
function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

module.exports = { Validator, parseId, parsePagination, escapeLike, cleanText };
