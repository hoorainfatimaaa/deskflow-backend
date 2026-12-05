const AuditLog = require('../models/AuditLog');
const { pageMeta } = require('../validators/common');

async function list({ page, limit, type, ticketId }) {
  const filter = {}; // tenant filter is added by the plugin
  if (type) filter.type = type;
  if (ticketId) filter.ticketId = ticketId;

  const [data, total] = await Promise.all([
    AuditLog.find(filter).sort({ occurredAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    AuditLog.countDocuments(filter),
  ]);
  return { data, meta: pageMeta(page, limit, total) };
}

module.exports = { list };