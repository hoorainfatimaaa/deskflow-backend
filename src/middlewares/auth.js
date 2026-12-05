const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { runWithTenant } = require('../utils/tenantContext');

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw AppError.unauthorized('Missing bearer token');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtAccessSecret);
  } catch {
    throw AppError.unauthorized('Invalid or expired access token');
  }
  if (!payload.tenantId) throw AppError.unauthorized('Token has no tenant');

  req.auth = { userId: payload.sub, tenantId: payload.tenantId, role: payload.role };
  runWithTenant(payload.tenantId, () => next());
}

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.auth.role)) {
    throw AppError.forbidden('You do not have permission to perform this action');
  }
  next();
};

module.exports = { authenticate, requireRole };