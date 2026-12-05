const auditService = require('../services/audit.service');

exports.list = async (req, res) => {
  res.json(await auditService.list(req.validatedQuery));
};