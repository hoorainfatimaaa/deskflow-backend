const userService = require('../services/user.service');

exports.create = async (req, res) => {
  res.status(201).json({ user: await userService.create(req.body) });
};
exports.list = async (req, res) => {
  res.json(await userService.list(req.validatedQuery));
};
exports.get = async (req, res) => {
  res.json({ user: await userService.getById(req.params.id) });
};
exports.update = async (req, res) => {
  res.json({ user: await userService.update(req.auth, req.params.id, req.body) });
};
exports.remove = async (req, res) => {
  await userService.deactivate(req.auth, req.params.id);
  res.status(204).send();
};
exports.updateRole = async (req, res) => {
  res.json({ user: await userService.update(req.auth, req.params.id, { role: req.body.role }) });
};