const { randomUUID } = require('crypto');
const { producer, TOPICS, kafkaStatus, setProducerReady, withTimeout } = require('../config/kafka');
const logger = require('../utils/logger');

const SEND_TIMEOUT_MS = 2000;
const idOf = (v) => String(v?._id ?? v);

function ticketSummary(ticket) {
  const c = ticket.createdBy;
  return {
    ticketNumber: ticket.number,
    title: ticket.title,
    priority: ticket.priority,
    status: ticket.status,
    assigneeId: ticket.assignee ? idOf(ticket.assignee) : null,
    customer: { id: idOf(c), name: c?.name ?? null, email: c?.email ?? null },
  };
}

async function send(event) {
  if (kafkaStatus() !== 'up') {
    logger.warn({ eventId: event.eventId, type: event.type }, 'kafka down, event not published');
    return;
  }
  try {
    await withTimeout(
      producer.send({
        topic: TOPICS.EVENTS,
        messages: [{ key: event.ticketId, value: JSON.stringify(event) }], // key = ticketId
      }),
      SEND_TIMEOUT_MS
    );
  } catch (err) {
    setProducerReady(false);
    logger.warn({ msg: err.message, eventId: event.eventId }, 'kafka publish failed, request not affected');
  }
}

// Fire and forget: never awaited, never throws into the request
function publish(type, ticket, payload) {
  const event = {
    eventId: randomUUID(),
    type,
    tenantId: idOf(ticket.tenantId),
    ticketId: idOf(ticket._id),
    occurredAt: new Date().toISOString(),
    payload,
  };
  send(event);
  return event;
}

const ticketCreated = (ticket) => publish('ticket.created', ticket, ticketSummary(ticket));

const statusChanged = (ticket, from, to, actorId) =>
  publish('ticket.status_changed', ticket, { ...ticketSummary(ticket), from, to, changedBy: idOf(actorId) });

const commentAdded = (ticket, comment) =>
  publish('comment.added', ticket, {
    ...ticketSummary(ticket),
    commentId: idOf(comment._id),
    authorId: idOf(comment.authorId),
    authorRole: comment.authorId?.role ?? null,
    body: comment.body,
  });

module.exports = { ticketCreated, statusChanged, commentAdded };