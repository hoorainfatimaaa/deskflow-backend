const { getIO } = require('../sockets/io');
const rooms = require('../sockets/rooms');
const logger = require('../utils/logger');

const plain = (v) => JSON.parse(JSON.stringify(v));
const idOf = (v) => String(v?._id ?? v); // works for ObjectId and populated documents

// Audience = staff of this tenant + the ticket owner. Never anyone else.
function emitToAudience(event, tenantId, ownerId, payload) {
  const io = getIO();
  if (!io) return;
  try {
    io.to(rooms.staffRoom(tenantId))
      .to(rooms.userRoom(tenantId, ownerId))
      .emit(event, plain(payload));
  } catch (err) {
    logger.warn({ msg: err.message, event }, 'realtime emit failed'); // never fail the request
  }
}

function ticketCreated(ticket) {
  emitToAudience('ticket:created', idOf(ticket.tenantId), idOf(ticket.createdBy), { ticket });
}

function ticketUpdated(ticket) {
  emitToAudience('ticket:updated', idOf(ticket.tenantId), idOf(ticket.createdBy), { ticket });
}

function commentAdded(ticket, comment) {
  emitToAudience('comment:added', idOf(ticket.tenantId), idOf(ticket.createdBy), {
    ticketId: idOf(ticket._id),
    comment,
  });
}

module.exports = { ticketCreated, ticketUpdated, commentAdded };