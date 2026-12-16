const app = require('./app');
const pool = require('./config/db');
const { port } = require('./config/env');

async function start() {
  try {
    await pool.query('SELECT 1');
    console.log('Terhubung ke database MySQL');
  } catch (err) {
    console.error('Gagal terhubung ke database:', err.message);
    process.exit(1);
  }

  // 0.0.0.0 agar API bisa diakses dari HP/emulator di jaringan yang sama
  app.listen(port, '0.0.0.0', () => {
    console.log(`Halal Detector API berjalan di http://localhost:${port}`);
  });
}

start();
