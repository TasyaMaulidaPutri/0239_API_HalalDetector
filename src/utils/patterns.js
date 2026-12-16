/**
 * Aturan karakter yang diizinkan untuk tiap jenis input.
 * \p{L} = huruf (termasuk huruf beraksen), \p{M} = tanda aksen, \p{N} = angka.
 * Karakter lain (emoji, < > { } \ ` ^ | ~, karakter kontrol) akan ditolak.
 */
module.exports = {
  // Nama orang: huruf, spasi, titik, apostrof, tanda hubung. Contoh: "Tasya M. Putri", "Nur'aini"
  personName: {
    regex: /^[\p{L}\p{M}][\p{L}\p{M}\s.'-]*$/u,
    message: 'hanya boleh berisi huruf, spasi, titik (.), apostrof (\'), dan tanda hubung (-)',
  },

  // Nama produk, merek, kategori. Contoh: "Indomie Goreng (Rendang)", "Teh 100% Asli"
  productText: {
    regex: /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\s.,'&()/%+-]*$/u,
    message: 'hanya boleh berisi huruf, angka, spasi, dan tanda . , \' & ( ) / % + -',
  },

  // Nama bahan. Contoh: "susu", "e120 (karmin)", "lesitin kedelai"
  ingredientName: {
    regex: /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\s.,'()-]*$/u,
    message: 'hanya boleh berisi huruf, angka, spasi, dan tanda . , \' ( ) -',
  },

  // Lokasi file foto di HP. Contoh: "/data/user/0/com.halaldetector/files/scans/scan_1.jpg"
  filePath: {
    regex: /^[\p{L}\p{N}_./:%-][\p{L}\p{N}\s_./:%-]*$/u,
    message: 'tidak valid',
  },

  // Teks bebas (catatan, alasan, penjelasan): huruf, angka, spasi/baris baru, tanda baca umum.
  // Emoji dan simbol seperti < > { } \ ` ^ | ~ ditolak.
  freeText: {
    regex: /^[\p{L}\p{M}\p{N}\s.,:;!?'"()[\]/%&+=*#@_-]*$/u,
    message: 'mengandung karakter yang tidak diizinkan (emoji atau simbol seperti < > { } \\ ` ^ | ~)',
  },
};
