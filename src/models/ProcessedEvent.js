const mongoose = require('mongoose');
const tenantPlugin = require('./plugins/tenantPlugin');

// Remembers which events the notification service already handled (idempotency)
const processedEventSchema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 }, // auto-delete after 7 days
});

processedEventSchema.plugin(tenantPlugin);

module.exports = mongoose.model('ProcessedEvent', processedEventSchema);