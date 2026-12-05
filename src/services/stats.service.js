const mongoose = require('mongoose');
const Ticket = require('../models/Ticket');

async function byStatus(auth) {
  // the tenant filter is added by the plugin; customers only count their own tickets
  const own =
    auth.role === 'customer'
      ? [{ $match: { createdBy: new mongoose.Types.ObjectId(auth.userId) } }]
      : [];

  const rows = await Ticket.aggregate([...own, { $group: { _id: '$status', count: { $sum: 1 } } }]);

  const counts = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
  for (const r of rows) counts[r._id] = r.count;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { stats: { ...counts, total } };
}

module.exports = { byStatus };