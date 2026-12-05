const statsService = require('../services/stats.service');

exports.get = async (req, res) => {
  res.json(await statsService.byStatus(req.auth));
};