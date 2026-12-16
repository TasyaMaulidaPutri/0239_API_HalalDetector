const mysql = require('mysql2/promise');
const { db } = require('./env');

// Satu pool koneksi dipakai bersama oleh seluruh aplikasi.
const pool = mysql.createPool({
  host: db.host,
  port: db.port,
  user: db.user,
  password: db.password,
  database: db.database,
  waitForConnections: true,
  connectionLimit: 10,
  // Kolom BOOLEAN di MySQL disimpan sebagai TINYINT(1); ubah jadi true/false di JSON.
  typeCast(field, next) {
    if (field.type === 'TINY' && field.length === 1) {
      const value = field.string();
      return value === null ? null : value === '1';
    }
    return next();
  },
  timezone: 'Z',
});

// Semua waktu disimpan dalam UTC; aplikasi Android yang mengubah ke zona waktu lokal.
pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

module.exports = pool;
