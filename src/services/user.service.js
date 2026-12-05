const bcrypt = require('bcryptjs');
const User = require('../models/User');
const cache = require('./cache.service');
const RefreshToken = require('../models/RefreshToken');
const AppError = require('../utils/AppError');
const { pageMeta } = require('../validators/common');

async function create({ name, email, password, role }) {
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, passwordHash, role });
  await cache.invalidateTenant();
  return user;
}

async function list({ page, limit, role, isActive }) {
  const filter = {};
  if (role) filter.role = role;
  if (isActive !== undefined) filter.isActive = isActive;

  const [data, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  return { data, meta: pageMeta(page, limit, total) };
}

async function getById(id) {
  const user = await User.findById(id);
  if (!user) throw AppError.notFound('User not found');
  return user;
}

async function update(auth, id, data) {
  const selfDemotion =
    id === auth.userId && ((data.role && data.role !== 'admin') || data.isActive === false);
  if (selfDemotion) throw AppError.badRequest('You cannot demote or deactivate yourself');

  const user = await getById(id);
  Object.assign(user, data);
  await user.save();
  if (data.isActive === false) {
    await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });
  }
  await cache.invalidateTenant();
  return user;
}

// DELETE deactivates (soft delete) so ticket history keeps its authors
async function deactivate(auth, id) {
  await update(auth, id, { isActive: false });
}

module.exports = { create, list, getById, update, deactivate };