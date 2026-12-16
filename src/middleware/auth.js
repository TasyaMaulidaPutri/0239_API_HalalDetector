const jwt = require('jsonwebtoken');
const { jwt: jwtConfig } = require('../config/env');
const ApiError = require('../utils/ApiError');

/**
 * Memastikan request membawa access token yang valid:
 *   Authorization: Bearer <access_token>
 * Jika valid, id pengguna disimpan di req.user.id.
 * Token kedaluwarsa -> 401, sehingga aplikasi memanggil /auth/refresh (REQ-AUTH-5).
 */
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(ApiError.unauthorized('Access token tidak ditemukan'));
  }

  try {
    const payload = jwt.verify(token, jwtConfig.accessSecret);
    req.user = { id: Number(payload.sub), email: payload.email };
    return next();
  } catch (err) {
    const message = err.name === 'TokenExpiredError'
      ? 'Access token kedaluwarsa'
      : 'Access token tidak valid';
    return next(ApiError.unauthorized(message));
  }
}

module.exports = authenticate;
