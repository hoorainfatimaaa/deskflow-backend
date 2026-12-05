const ticketService = require('../services/ticket.service');
const commentService = require('../services/comment.service');

exports.create = async (req, res) => {
  res.status(201).json({ ticket: await ticketService.create(req.auth, req.body) });
};
exports.list = async (req, res) => {
  res.json(await ticketService.list(req.auth, req.validatedQuery));
};
exports.get = async (req, res) => {
  res.json({ ticket: await ticketService.getById(req.auth, req.params.id) });
};
exports.update = async (req, res) => {
  res.json({ ticket: await ticketService.update(req.auth, req.params.id, req.body) });
};
exports.changeStatus = async (req, res) => {
  res.json({ ticket: await ticketService.changeStatus(req.auth, req.params.id, req.body.status) });
};
exports.remove = async (req, res) => {
  await ticketService.remove(req.auth, req.params.id);
  res.status(204).send();
};

exports.addComment = async (req, res) => {
  res.status(201).json({ comment: await commentService.add(req.auth, req.params.id, req.body) });
};
exports.listComments = async (req, res) => {
  res.json(await commentService.list(req.auth, req.params.id, req.validatedQuery));
};