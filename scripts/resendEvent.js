require('../src/config/env');
const mongoose = require('mongoose');
const { connectMongo } = require('../src/config/db');
const { createKafka, TOPICS } = require('../src/config/kafka');
const AuditLog = require('../src/models/AuditLog');

async function main() {
  await connectMongo();
  const eventId = process.argv[2];

  if (!eventId) {
    const recent = await AuditLog.find().sort({ occurredAt: -1 }).limit(5).setOptions({ skipTenant: true });
    console.log('Usage: node scripts/resendEvent.js <eventId>\nRecent events:');
    recent.forEach((e) => console.log(`  ${e.eventId}  ${e.type}`));
    return;
  }

  const doc = await AuditLog.findOne({ eventId }).setOptions({ skipTenant: true });
  if (!doc) {
    console.log('Event not found in auditLogs');
    return;
  }

  const event = {
    eventId: doc.eventId,
    type: doc.type,
    tenantId: doc.tenantId.toString(),
    ticketId: doc.ticketId,
    occurredAt: doc.occurredAt.toISOString(),
    payload: doc.payload,
  };

  const producer = createKafka('resend-script').producer();
  await producer.connect();
  await producer.send({ topic: TOPICS.EVENTS, messages: [{ key: event.ticketId, value: JSON.stringify(event) }] });
  await producer.disconnect();
  console.log(`Re-sent event ${eventId} (${event.type})`);
}

main()
  .catch((err) => console.error(err))
  .finally(() => mongoose.disconnect());