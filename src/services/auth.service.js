const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('crypto');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');

const slugify = (s) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, tenantId: user.tenantId.toString(), role: user.role },
    env.jwtAccessSecret,
    { expiresIn: env.accessTokenTtl }
  );
}

async function issueRefreshToken(user) {
  const jti = randomUUID();
  const expiresAt = new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
  await RefreshToken.create({ jti, userId: user._id, tenantId: user.tenantId, expiresAt });
  return jwt.sign(
    { sub: user.id, tenantId: user.tenantId.toString(), jti },
    env.jwtRefreshSecret,
    { expiresIn: `${env.refreshTokenTtlDays}d` }
  );
}

async function buildSession(user) {
  return {
    user,
    accessToken: signAccessToken(user),
    refreshToken: await issueRefreshToken(user),
  };
}

function verifyRefresh(token) {
  try {
    return jwt.verify(token, env.jwtRefreshSecret);
  } catch {
    throw AppError.unauthorized('Invalid or expired refresh token');
  }
}

async function register({ companyName, name, email, password }) {
  if (await User.exists({ email }).setOptions({ skipTenant: true })) throw AppError.conflict('Email already registered');

  let slug = slugify(companyName);
  if (await Tenant.exists({ slug })) slug = `${slug}-${randomUUID().slice(0, 6)}`;

  const tenant = await Tenant.create({ name: companyName, slug });
  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      tenantId: tenant._id,
      name,
      email,
      passwordHash,
      role: 'admin',
    });
    const session = await buildSession(user);
    return { tenant, ...session };
  } catch (err) {
    await Tenant.deleteOne({ _id: tenant._id }); // do not leave an orphan tenant
    throw err;
  }
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash').setOptions({ skipTenant: true });
  const ok = user && user.isActive && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw AppError.unauthorized('Invalid email or password');
  return buildSession(user);
}

async function refresh(refreshToken) {
  const payload = verifyRefresh(refreshToken);

  // Atomically revoke the token. Only one caller can win this.
  const revoked = await RefreshToken.findOneAndUpdate(
    { jti: payload.jti, revokedAt: null },
    { revokedAt: new Date() }
  );

  if (!revoked) {
    // Token unknown or already used: possible theft, kill every session of this user
    await RefreshToken.updateMany(
      { userId: payload.sub, revokedAt: null },
      { revokedAt: new Date() }
    );
    throw AppError.unauthorized('Refresh token reuse detected, please log in again');
  }

  const user = await User.findById(payload.sub).setOptions({ skipTenant: true });
  if (!user || !user.isActive) throw AppError.unauthorized('User no longer active');
  return buildSession(user);
}

async function logout(refreshToken) {
  const payload = verifyRefresh(refreshToken);
  await RefreshToken.updateOne({ jti: payload.jti, revokedAt: null }, { revokedAt: new Date() });
}

module.exports = { register, login, refresh, logout };