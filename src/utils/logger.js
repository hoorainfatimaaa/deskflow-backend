const pino = require('pino');
const env = require('../config/env');

const logger = pino({
  level: env.nodeEnv === 'test' ? 'silent' : 'info',
  base: { service: 'deskflow-api' },
});

module.exports = logger;