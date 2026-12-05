const http = require('http');
const app = require('./app');
const env = require('./config/env');
const logger = require('./utils/logger');
const { initSocket } = require('./sockets');
const { connectMongo } = require('./config/db');
const { connectRedis } = require('./config/redis');
const { connectProducer, startKafkaProbe } = require('./config/kafka');
async function main() {
  await connectMongo();
  await connectRedis();
  await connectProducer();
  startKafkaProbe();

  const server = http.createServer(app);
  initSocket(server);
  server.listen(env.port, () => {
    logger.info(`DeskFlow API listening on port ${env.port}`);
  });
}

main().catch((err) => {
  logger.error({ err }, 'failed to start');
  process.exit(1);
});