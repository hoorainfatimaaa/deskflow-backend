const mongoose = require('mongoose');
const env = require('../config/env');
const baseLogger = require('../utils/logger');
const { connectMongo } = require('../config/db');
const { createKafka, ensureTopics, TOPICS } = require('../config/kafka');
const ProcessedEvent = require('../models/ProcessedEvent');
const { runWithTenant } = require('../utils/tenantContext');

const logger = baseLogger.child({ component: 'notification-service' });
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 500;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// "Sends" an email (a log line is enough for the assignment)
function sendEmail(event) {
  if (env.failNotify) throw new Error('FAIL_NOTIFY is on: simulated email provider failure');

  const p = event.payload;
  const to = p.customer?.email;
  let subject;
  if (event.type === 'ticket.created') {
    subject = `We received your ticket #${p.ticketNumber}: ${p.title}`;
  } else if (event.type === 'ticket.status_changed') {
    subject = `Your ticket #${p.ticketNumber} moved from ${p.from} to ${p.to}`;
  } else if (event.type === 'comment.added') {
    if (p.authorId === p.customer?.id) {
      logger.info({ eventId: event.eventId }, 'comment written by the customer, no email needed');
      return;
    }
    subject = `New reply on your ticket #${p.ticketNumber}`;
  } else {
    logger.info({ eventId: event.eventId, type: event.type }, 'unknown event type, ignored');
    return;
  }

  logger.info({ eventId: event.eventId, type: event.type, to, subject }, 'EMAIL SENT');
}

async function handle(event) {
  await runWithTenant(event.tenantId, async () => {
    // Idempotency: same eventId delivered twice sends only one email
    if (await ProcessedEvent.exists({ eventId: event.eventId })) {
      logger.info({ eventId: event.eventId }, 'DUPLICATE event skipped, no second email');
      return;
    }
    sendEmail(event);
    try {
      await ProcessedEvent.create({ eventId: event.eventId });
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  });
}

async function processWithRetry(event) {
  let lastErr;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      await handle(event);
      return null;
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_RETRIES) {
        const delay = BASE_DELAY_MS * 2 ** attempt; // 500ms, 1s, 2s
        logger.warn({ eventId: event.eventId, attempt: attempt + 1, retryInMs: delay, msg: err.message }, 'notification failed, retrying');
        await sleep(delay);
      }
    }
  }
  return lastErr;
}

async function main() {
  await connectMongo();
  const kafka = createKafka('notification-service', 8);
  await ensureTopics(kafka);

  const dlqProducer = kafka.producer();
  await dlqProducer.connect();

  const consumer = kafka.consumer({ groupId: 'notification-service' });
  await consumer.connect();
  await consumer.subscribe({ topic: TOPICS.EVENTS, fromBeginning: false });

  const toDlq = async (key, original, error) => {
    await dlqProducer.send({
      topic: TOPICS.DLQ,
      messages: [{
        key,
        value: JSON.stringify({
          failedBy: 'notification-service',
          error: error.message,
          attempts: MAX_RETRIES + 1,
          failedAt: new Date().toISOString(),
          originalEvent: original,
        }),
      }],
    });
  };

  await consumer.run({
    eachMessage: async ({ message }) => {
      const key = message.key?.toString();
      const raw = message.value?.toString();
      let event;
      try {
        event = JSON.parse(raw);
      } catch {
        await toDlq(key, raw, new Error('invalid JSON'));
        return;
      }

      const failure = await processWithRetry(event);
      if (failure) {
        await toDlq(key, event, failure);
        logger.error({ eventId: event.eventId, msg: failure.message }, 'moved to dead-letter topic ticket.events.dlq');
      }
    },
  });

  logger.info({ failNotify: env.failNotify }, 'notification-service running');

  const shutdown = async () => {
    await consumer.disconnect().catch(() => {});
    await dlqProducer.disconnect().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.error({ msg: err.message }, 'notification-service failed to start');
  process.exit(1);
});