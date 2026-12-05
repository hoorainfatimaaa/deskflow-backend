const { Kafka, logLevel } = require('kafkajs');
const env = require('./env');
const logger = require('../utils/logger');

const kafka = new Kafka({
  clientId: 'deskflow',
  brokers: env.kafkaBrokers,
  logLevel: logLevel.NOTHING,
  connectionTimeout: 2000,
  retry: { retries: 1, initialRetryTime: 200 },
});

const producer = kafka.producer({ allowAutoTopicCreation: false });
let producerReady = false;

async function connectProducer() {
  try {
    await producer.connect();
    producerReady = true;
    logger.info('Kafka producer connected');
  } catch (err) {
    producerReady = false;
    logger.warn('Kafka unavailable at startup, continuing without it');
  }
}

function kafkaStatus() {
  return producerReady ? 'up' : 'down';
}

function setProducerReady(value) {
  producerReady = value;
}

module.exports = { kafka, producer, connectProducer, kafkaStatus, setProducerReady };