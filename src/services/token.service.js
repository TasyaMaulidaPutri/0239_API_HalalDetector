const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { jwt: jwtConfig } = require('../config/env');

// Refresh token disimpan di database sebagai hash SHA-256 (token asli tidak disimpan).
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createAccessToken(user) {
  return jwt.sign({ sub: String(user.id), email: user.email }, jwtConfig.accessSecret, {
    expiresIn: jwtConfig.accessExpiresIn,
  });
}

async function createRefreshToken(userId, conn = pool) {
  const token = crypto.randomBytes(48).toString('hex');
  const expiresAt = new Date(Date.now() + jwtConfig.refreshExpiresDays * 24 * 60 * 60 * 1000);

  await conn.query(
    'INSERT INTO refresh_token (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
    [userId, hashToken(token), expiresAt],
  );
  return token;
}

/** Membuat pasangan access token + refresh token untuk user. */
async function issueTokens(user, conn = pool) {
  return {
    access_token: createAccessToken(user),
    refresh_token: await createRefreshToken(user.id, conn),
    token_type: 'Bearer',
    expires_in: jwtConfig.accessExpiresIn,
  };
}

/** Mencari refresh token yang masih aktif (belum dicabut dan belum kedaluwarsa). */
async function findActiveRefreshToken(token, conn = pool) {
  const [rows] = await conn.query(
    `SELECT rt.id, rt.user_id, u.email
       FROM refresh_token rt
       JOIN \`user\` u ON u.id = rt.user_id
      WHERE rt.token_hash = ? AND rt.revoked = FALSE AND rt.expires_at > UTC_TIMESTAMP()
      FOR UPDATE`,
    [hashToken(token)],
  );
  return rows[0] || null;
}

async function revokeRefreshToken(token, userId, conn = pool) {
  const [result] = await conn.query(
    'UPDATE refresh_token SET revoked = TRUE WHERE token_hash = ? AND user_id = ? AND revoked = FALSE',
    [hashToken(token), userId],
  );
  return result.affectedRows > 0;
}

module.exports = {
  issueTokens,
  findActiveRefreshToken,
  revokeRefreshToken,
  hashToken,
};
