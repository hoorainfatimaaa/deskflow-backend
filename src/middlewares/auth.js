const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw AppError.unauthorized('Missing bearer token');

  try {
    const payload = jwt.verify(token, env.jwtAccessSecret);
    req.auth = { userId: payload.sub, tenantId: payload.tenantId, role: payload.role };
    next();
  } catch {
    throw AppError.unauthorized('Invalid or expired access token');
  }
}

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.auth.role)) {
    throw AppError.forbidden('You do not have permission to perform this action');
  }
  next();
};

module.exports = { authenticate, requireRole };