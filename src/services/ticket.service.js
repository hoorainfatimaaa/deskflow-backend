const Ticket = require('../models/Ticket');
const events = require('./event.service');
const Counter = require('../models/Counter');
const Comment = require('../models/Comment');
const User = require('../models/User');
const cache = require('./cache.service');
const realtime = require('./realtime.service');
const AppError = require('../utils/AppError');
const { pageMeta } = require('../validators/common');

// Status workflow: open -> in_progress -> resolved -> closed
const TRANSITIONS = {
  open: ['in_progress'],
  in_progress: ['resolved'],
  resolved: ['closed'],
  closed: [],
};

const POPULATE = [
  { path: 'assignee', select: 'name email role' },
  { path: 'createdBy', select: 'name email role' },
];

// Ownership check: customers only ever see their own tickets
const ownerScope = (auth) => (auth.role === 'customer' ? { createdBy: auth.userId } : {});

async function assertAssignable(userId) {
  const user = await User.findOne({ _id: userId, isActive: true, role: { $in: ['agent', 'admin'] } });
  if (!user) throw AppError.badRequest('Assignee must be an active agent or admin of your company');
}

async function findTicketOrThrow(auth, id) {
  const ticket = await Ticket.findOne({ _id: id, ...ownerScope(auth) });
  if (!ticket) throw AppError.notFound('Ticket not found');
  return ticket;
}

async function create(auth, data) {
  if (auth.role === 'customer' && data.assigneeId) {
    throw AppError.forbidden('Customers cannot assign tickets');
  }
  if (data.assigneeId) await assertAssignable(data.assigneeId);

  const counter = await Counter.findOneAndUpdate(
    { key: 'ticket' },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );

  const ticket = await Ticket.create({
    number: counter.seq,
    title: data.title,
    description: data.description,
    priority: data.priority,
    assignee: data.assigneeId ?? null,
    createdBy: auth.userId,
  });
  const populated = await ticket.populate(POPULATE);
await cache.invalidateTenant(auth.tenantId);
realtime.ticketCreated(populated);
events.ticketCreated(populated);
return populated;
}

async function list(auth, q) {
  const filter = { ...ownerScope(auth) };
  if (q.status) filter.status = q.status;
  if (q.priority) filter.priority = q.priority;
  if (q.assignee) filter.assignee = q.assignee;
  if (q.search) {
    const rx = new RegExp(q.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: rx }, { description: rx }];
  }

  const [data, total] = await Promise.all([
    Ticket.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .populate(POPULATE),
    Ticket.countDocuments(filter),
  ]);
  return { data, meta: pageMeta(q.page, q.limit, total) };
}

async function getById(auth, id) {
  const ticket = await findTicketOrThrow(auth, id);
  return ticket.populate(POPULATE);
}

async function update(auth, id, input) {
  const { status, ...data } = input;

  // A status in the body uses the same workflow rules (409 on invalid transition)
  if (status !== undefined) {
    const changed = await changeStatus(auth, id, status);
    if (Object.keys(data).length === 0) return changed;
  }

  const ticket = await findTicketOrThrow(auth, id);

  if (data.title !== undefined) ticket.title = data.title;
  if (data.description !== undefined) ticket.description = data.description;
  if (data.priority !== undefined) ticket.priority = data.priority;
  if (data.assigneeId !== undefined) {
    if (data.assigneeId) await assertAssignable(data.assigneeId);
    ticket.assignee = data.assigneeId;
  }
  await ticket.save();
  const populated = await ticket.populate(POPULATE);
  await cache.invalidateTenant(auth.tenantId);
  realtime.ticketUpdated(populated);
  return populated;
}

async function changeStatus(auth, id, status) {
  const ticket = await findTicketOrThrow(auth, id);
  const from = ticket.status;

  if (!TRANSITIONS[from].includes(status)) {
    throw AppError.conflict(`Invalid status transition: ${from} -> ${status}`);
  }

  // The "status: from" condition stops two agents changing it at the same moment
  const updated = await Ticket.findOneAndUpdate(
    { _id: ticket._id, status: from },
    { status },
    { new: true }
  ).populate(POPULATE);
  if (!updated) throw AppError.conflict('Ticket was changed by someone else, please retry');
  await cache.invalidateTenant(auth.tenantId);
  realtime.ticketUpdated(updated);
  events.statusChanged(updated, from, status, auth.userId);
  return updated;
}

async function remove(auth, id) {
  const ticket = await findTicketOrThrow(auth, id);
  await Ticket.deleteOne({ _id: ticket._id });
  await Comment.deleteMany({ ticketId: ticket._id });
  await cache.invalidateTenant(auth.tenantId);
}

module.exports = { create, list, getById, update, changeStatus, remove, findTicketOrThrow };