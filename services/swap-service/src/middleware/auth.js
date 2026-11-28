const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('../errors');

function requireLogin(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Login token is missing');
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Login token is invalid or expired');
  }

  req.user = { employeeId: payload.employeeId, role: payload.role, name: payload.name };
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) {
        throw new HttpError(403, `Only ${role}s can do this`);
    }
    next();
  };
}

module.exports = { requireLogin, requireRole };