const mongoose = require('mongoose');
const tenantPlugin = require('./plugins/tenantPlugin');

const ticketSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    status: { type: String, enum: ['open', 'in_progress', 'resolved', 'closed'], default: 'open' },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

ticketSchema.plugin(tenantPlugin);

// unique ticket number PER TENANT (compound index)
ticketSchema.index({ tenantId: 1, number: 1 }, { unique: true });
ticketSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
ticketSchema.index({ tenantId: 1, createdBy: 1, createdAt: -1 });

module.exports = mongoose.model('Ticket', ticketSchema);