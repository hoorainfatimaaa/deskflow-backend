const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const logger = require('../utils/logger');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const ticketService = require('../services/ticket.service');
const { runWithTenant } = require('../utils/tenantContext');
const { objectId } = require('../validators/common');
const { setIO } = require('./io');
const rooms = require('./rooms');
const presence = require('./presence');

const plain = (v) => JSON.parse(JSON.stringify(v));

// Wraps a handler so it always answers through the acknowledgement callback
const withAck = (fn) => async (payload, ack) => {
  if (typeof payload === 'function') { ack = payload; payload = {}; }
  if (typeof ack !== 'function') ack = () => {};
  try {
    ack({ ok: true, ...(await fn(payload || {})) });
  } catch (err) {
    ack({ ok: false, error: err.isOperational ? err.message : 'Internal error' });
  }
};

function broadcastPresence(io, tenantId) {
  io.to(rooms.tenantRoom(tenantId)).emit('presence:update', { agents: presence.list(tenantId) });
}

// Same ownership rules as the REST API (404 for other tenants / other customers' tickets)
async function joinTicket(socket, ticketId) {
  if (!objectId.safeParse(ticketId).success) throw AppError.badRequest('Invalid ticket id');
  const { auth } = socket.data;
  await runWithTenant(auth.tenantId, () => ticketService.findTicketOrThrow(auth, ticketId));
  await socket.join(rooms.ticketRoom(ticketId));
}

function initSocket(httpServer) {
  const io = new Server(httpServer, { cors: { origin: '*' } }); // auth is by token, not cookies
  setIO(io);

  // 1) Authenticate EVERY connection in the handshake
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('unauthorized'));

      const payload = jwt.verify(token, env.jwtAccessSecret);
      const user = await User.findById(payload.sub).setOptions({ skipTenant: true });
      if (!user || !user.isActive || user.tenantId.toString() !== payload.tenantId) {
        return next(new Error('unauthorized'));
      }

      socket.data.user = { id: user.id, name: user.name, role: user.role };
      socket.data.auth = { userId: user.id, tenantId: payload.tenantId, role: user.role };
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const { user, auth } = socket.data;
    const { tenantId } = auth;
    const isStaff = user.role !== 'customer';

    // 2) Rooms come from the verified token, so they are rebuilt on every reconnect
    socket.join(rooms.tenantRoom(tenantId));
    socket.join(rooms.userRoom(tenantId, user.id));
    if (isStaff) {
      socket.join(rooms.staffRoom(tenantId));
      presence.add(tenantId, user, socket.id);
      broadcastPresence(io, tenantId);
    }
    logger.info({ userId: user.id, tenantId, role: user.role }, 'socket connected');

    // Snapshot + rejoin after a reconnect (answered through the acknowledgement)
    socket.on('snapshot', withAck(async (payload) => {
      const ids = Array.isArray(payload.ticketIds) ? payload.ticketIds.slice(0, 50) : [];
      const rejoined = [];
      for (const id of ids) {
        try {
          await joinTicket(socket, id);
          rejoined.push(id);
        } catch { /* ticket no longer accessible, skip it */ }
      }
      const { data } = await runWithTenant(tenantId, () => ticketService.list(auth, { page: 1, limit: 20 }));
      return {
        tickets: plain(data),
        onlineAgents: presence.list(tenantId),
        rejoined,
        serverTime: new Date().toISOString(),
      };
    }));

    // Open a ticket => join ticket:<id>
    socket.on('ticket:join', withAck(async ({ ticketId }) => {
      await joinTicket(socket, ticketId);
      return { room: rooms.ticketRoom(ticketId) };
    }));

    socket.on('ticket:leave', withAck(async ({ ticketId }) => {
      await socket.leave(rooms.ticketRoom(ticketId));
      return {};
    }));

    // Typing indicator: only people inside that ticket room see it
    socket.on('ticket:typing', (payload) => {
      const { ticketId, isTyping } = payload || {};
      const room = rooms.ticketRoom(ticketId);
      if (!socket.rooms.has(room)) return; // must have joined (and passed the access check)
      socket.to(room).emit('ticket:typing', {
        ticketId,
        isTyping: Boolean(isTyping),
        user: { id: user.id, name: user.name },
      });
    });

    socket.on('disconnect', () => {
      if (isStaff) {
        presence.remove(tenantId, user.id, socket.id);
        broadcastPresence(io, tenantId);
      }
    });
  });

  return io;
}

module.exports = { initSocket };