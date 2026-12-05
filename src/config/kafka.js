const { Kafka, logLevel } = require('kafkajs');
const env = require('./env');
const logger = require('../utils/logger');

const TOPICS = { EVENTS: 'ticket.events', DLQ: 'ticket.events.dlq' };

function createKafka(clientId, retries = 1) {
  return new Kafka({
    clientId,
    brokers: env.kafkaBrokers,
    logLevel: logLevel.NOTHING,
    connectionTimeout: 2000,
    requestTimeout: 5000,
    retry: { retries, initialRetryTime: 300 },
  });
}

const kafka = createKafka('deskflow-api');
const producer = kafka.producer({ allowAutoTopicCreation: false });
let producerReady = false;

producer.on(producer.events.DISCONNECT, () => { producerReady = false; });

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('kafka timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// ticket.events needs 3 partitions; the DLQ needs just one
async function ensureTopics(k = kafka) {
  const admin = k.admin();
  await admin.connect();
  try {
    await admin.createTopics({
      waitForLeaders: true,
      topics: [
        { topic: TOPICS.EVENTS, numPartitions: 3, replicationFactor: 1 },
        { topic: TOPICS.DLQ, numPartitions: 1, replicationFactor: 1 },
      ],
    });
  } finally {
    await admin.disconnect().catch(() => {});
  }
}

async function connectProducer() {
  try {
    await producer.connect();
    await ensureTopics();
    producerReady = true;
    logger.info('Kafka producer connected');
  } catch (err) {
    producerReady = false;
    logger.warn('Kafka unavailable at startup, continuing without it');
  }
}

// Every 5s: is Kafka reachable? If it came back, reconnect the producer.
let probing = false;
async function probe() {
  if (probing) return;
  probing = true;
  const admin = kafka.admin();
  try {
    await withTimeout(admin.connect(), 3000);
    await withTimeout(admin.listTopics(), 3000);
    if (!producerReady) {
      await producer.connect();
      await ensureTopics();
      producerReady = true;
      logger.info('Kafka is reachable again, producer ready');
    }
  } catch {
    if (producerReady) logger.warn('Kafka became unreachable');
    producerReady = false;
  } finally {
    admin.disconnect().catch(() => {});
    probing = false;
  }
}

function startKafkaProbe() {
  setInterval(probe, 5000).unref();
}

const kafkaStatus = () => (producerReady ? 'up' : 'down');
const setProducerReady = (value) => { producerReady = value; };

module.exports = {
  kafka, producer, TOPICS, createKafka, ensureTopics, withTimeout,
  connectProducer, startKafkaProbe, kafkaStatus, setProducerReady,
};