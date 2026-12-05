const Comment = require('../models/Comment');
const AppError = require('../utils/AppError');
const ticketService = require('./ticket.service');
const realtime = require('./realtime.service');
const events = require('./event.service');
const { pageMeta } = require('../validators/common');

const POPULATE = { path: 'authorId', select: 'name email role' };

async function add(auth, ticketId, { body }) {
  const ticket = await ticketService.findTicketOrThrow(auth, ticketId); // also enforces ownership
  if (ticket.status === 'closed') throw AppError.conflict('Cannot comment on a closed ticket');
  const comment = await Comment.create({ ticketId: ticket._id, authorId: auth.userId, body });
  const populated = await comment.populate(POPULATE);
  await ticket.populate({ path: 'createdBy', select: 'name email role' });
  realtime.commentAdded(ticket, populated);
  events.commentAdded(ticket, populated);
  return populated;
}

async function list(auth, ticketId, { page, limit }) {
  const ticket = await ticketService.findTicketOrThrow(auth, ticketId);
  const filter = { ticketId: ticket._id };

  const [data, total] = await Promise.all([
    Comment.find(filter).sort({ createdAt: 1 }).skip((page - 1) * limit).limit(limit).populate(POPULATE),
    Comment.countDocuments(filter),
  ]);
  return { data, meta: pageMeta(page, limit, total) };
}

module.exports = { add, list };