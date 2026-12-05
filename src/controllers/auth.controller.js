const authService = require('../services/auth.service');
const User = require('../models/User');
const AppError = require('../utils/AppError');

exports.register = async (req, res) => {
  const result = await authService.register(req.body);
  res.status(201).json(result);
};

exports.login = async (req, res) => {
  const result = await authService.login(req.body);
  res.status(200).json(result);
};

exports.refresh = async (req, res) => {
  const result = await authService.refresh(req.body.refreshToken);
  res.status(200).json(result);
};

exports.logout = async (req, res) => {
  await authService.logout(req.body.refreshToken);
  res.status(204).send();
};

exports.me = async (req, res) => {
  const user = await User.findById(req.auth.userId);
  if (!user) throw AppError.unauthorized('User not found');
  res.json({ user });
};