const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/response');
const { Validator } = require('../utils/validator');
const patterns = require('../utils/patterns');
const tokenService = require('../services/token.service');

const BCRYPT_ROUNDS = 10;

function publicUser(row) {
  return { id: row.id, name: row.name, email: row.email, created_at: row.created_at };
}

/** POST /auth/register  (REQ-AUTH-1, 2, 3) */
async function register(req, res) {
  const v = new Validator(req.body);
  const name = v.string('name', { label: 'Nama', required: true, max: 100, pattern: patterns.personName });
  const email = v.email('email');
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) v.errors.password = 'Password wajib diisi';
  else if (password.length < 8) v.errors.password = 'Password minimal 8 karakter';
  else if (password.length > 72) v.errors.password = 'Password maksimal 72 karakter';
  v.check();

  const [existing] = await pool.query('SELECT id FROM `user` WHERE email = ?', [email]);
  if (existing.length > 0) {
    throw ApiError.conflict('Email sudah terdaftar');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const [result] = await pool.query(
    'INSERT INTO `user` (name, email, password_hash) VALUES (?, ?, ?)',
    [name, email, passwordHash],
  );

  const [rows] = await pool.query('SELECT * FROM `user` WHERE id = ?', [result.insertId]);
  return created(res, publicUser(rows[0]), 'Registrasi berhasil, silakan login');
}

/** POST /auth/login  (REQ-AUTH-4, 7) */
async function login(req, res) {
  const v = new Validator(req.body);
  const email = v.email('email');
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) v.errors.password = 'Password wajib diisi';
  v.check();

  const [rows] = await pool.query('SELECT * FROM `user` WHERE email = ?', [email]);
  const user = rows[0];
  const valid = user ? await bcrypt.compare(password, user.password_hash) : false;

  // Pesan sama untuk email tidak terdaftar maupun password salah (REQ-AUTH-7).
  if (!valid) {
    throw ApiError.unauthorized('Email atau password salah');
  }

  const tokens = await tokenService.issueTokens(user);
  return ok(res, { user: publicUser(user), ...tokens }, 'Login berhasil');
}

/**
 * POST /auth/refresh
 * Menukar refresh token dengan pasangan token baru. Refresh token lama
 * langsung dicabut (rotasi), jadi satu refresh token hanya bisa dipakai sekali.
 */
async function refresh(req, res) {
  const refreshToken = req.body?.refresh_token;
  if (typeof refreshToken !== 'string' || !refreshToken) {
    throw ApiError.badRequest('refresh_token wajib diisi');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const stored = await tokenService.findActiveRefreshToken(refreshToken, conn);
    if (!stored) {
      await conn.rollback();
      throw ApiError.unauthorized('Refresh token tidak valid atau kedaluwarsa');
    }

    await conn.query('UPDATE refresh_token SET revoked = TRUE WHERE id = ?', [stored.id]);
    const tokens = await tokenService.issueTokens({ id: stored.user_id, email: stored.email }, conn);
    await conn.commit();

    return ok(res, tokens, 'Token berhasil diperbarui');
  } catch (err) {
    if (!(err instanceof ApiError)) await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** POST /auth/logout  (REQ-AUTH-10, NFR-SEC-7) */
async function logout(req, res) {
  const refreshToken = req.body?.refresh_token;
  if (typeof refreshToken !== 'string' || !refreshToken) {
    throw ApiError.badRequest('refresh_token wajib diisi');
  }
  await tokenService.revokeRefreshToken(refreshToken, req.user.id);
  return ok(res, null, 'Logout berhasil');
}

/** GET /auth/me — data profil pengguna yang sedang login */
async function me(req, res) {
  const [rows] = await pool.query('SELECT * FROM `user` WHERE id = ?', [req.user.id]);
  if (rows.length === 0) throw ApiError.unauthorized('Akun tidak ditemukan');
  return ok(res, publicUser(rows[0]));
}

module.exports = { register, login, refresh, logout, me };
