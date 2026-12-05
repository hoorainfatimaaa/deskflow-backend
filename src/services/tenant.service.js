const Tenant = require('../models/Tenant');
const AppError = require('../utils/AppError');

async function getMine(tenantId) {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw AppError.notFound('Tenant not found');
  return tenant;
}

async function updateMine(tenantId, { name }) {
  const tenant = await getMine(tenantId);
  tenant.name = name;
  await tenant.save();
  return tenant;
}

module.exports = { getMine, updateMine };