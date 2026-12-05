const mongoose = require('mongoose');
const tenantPlugin = require('./plugins/tenantPlugin');

const auditLogSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true }, // replayed events are stored once
    type: { type: String, required: true },
    ticketId: { type: String, required: true },
    occurredAt: { type: Date, required: true },
    payload: { type: mongoose.Schema.Types.Mixed },
    partition: Number,
    offset: String,
  },
  { timestamps: true }
);

auditLogSchema.plugin(tenantPlugin);
auditLogSchema.index({ tenantId: 1, occurredAt: -1 });
auditLogSchema.index({ tenantId: 1, ticketId: 1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);