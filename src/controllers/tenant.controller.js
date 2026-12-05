const tenantService = require('../services/tenant.service');

exports.getMine = async (req, res) => {
  res.json({ tenant: await tenantService.getMine(req.auth.tenantId) });
};
exports.updateMine = async (req, res) => {
  res.json({ tenant: await tenantService.updateMine(req.auth.tenantId, req.body) });
};