const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../utils/logger');

async function connectMongo() {
  await mongoose.connect(env.mongoUri);
  logger.info('MongoDB connected');
}

function mongoStatus() {
  return mongoose.connection.readyState === 1 ? 'up' : 'down';
}

module.exports = { connectMongo, mongoStatus };