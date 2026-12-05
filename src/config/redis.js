const { createClient } = require('redis');
const env = require('./env');
const logger = require('../utils/logger');

const client = createClient({
  url: env.redisUrl,
  disableOfflineQueue: true, // fail immediately when disconnected, never hang
  socket: {
    connectTimeout: 2000,
    reconnectStrategy: (retries) => Math.min(retries * 200, 3000),
  },
});

client.on('error', (err) => logger.warn({ msg: err.message }, 'redis error'));
client.on('ready', () => logger.info('Redis ready'));
client.on('end', () => logger.warn('Redis connection closed'));

async function connectRedis() {
  try {
    await client.connect();
  } catch (err) {
    logger.warn('Redis unavailable at startup, continuing without it');
  }
}

function redisStatus() {
  return client.isReady ? 'up' : 'down';
}

module.exports = { redis: client, connectRedis, redisStatus };