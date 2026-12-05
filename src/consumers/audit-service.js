const mongoose = require('mongoose');
const baseLogger = require('../utils/logger');
const { connectMongo } = require('../config/db');
const { createKafka, ensureTopics, TOPICS } = require('../config/kafka');
const AuditLog = require('../models/AuditLog');
const { runWithTenant } = require('../utils/tenantContext');

const logger = baseLogger.child({ component: 'audit-service' });

async function main() {
  await connectMongo();
  const kafka = createKafka('audit-service', 8);
  await ensureTopics(kafka);

  const consumer = kafka.consumer({ groupId: 'audit-service' });
  await consumer.connect();
  await consumer.subscribe({ topic: TOPICS.EVENTS, fromBeginning: true });

  await consumer.run({
    eachMessage: async ({ partition, message }) => {
      let event;
      try {
        event = JSON.parse(message.value.toString());
      } catch {
        logger.warn('invalid JSON message skipped');
        return;
      }
      if (!event.eventId || !event.tenantId) {
        logger.warn('event without eventId/tenantId skipped');
        return;
      }

      await runWithTenant(event.tenantId, async () => {
        try {
          await AuditLog.create({
            eventId: event.eventId,
            type: event.type,
            ticketId: event.ticketId,
            occurredAt: new Date(event.occurredAt),
            payload: event.payload,
            partition,
            offset: message.offset,
          });
          logger.info({ eventId: event.eventId, type: event.type, partition }, 'AUDIT stored');
        } catch (err) {
          if (err.code === 11000) {
            logger.info({ eventId: event.eventId }, 'duplicate event, already audited');
            return;
          }
          throw err; // transient failure: Kafka redelivers the message
        }
      });
    },
  });

  logger.info('audit-service running');

  const shutdown = async () => {
    await consumer.disconnect().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.error({ msg: err.message }, 'audit-service failed to start');
  process.exit(1);
});