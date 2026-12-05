const mongoose = require('mongoose');
const tenantPlugin = require('./plugins/tenantPlugin');

const counterSchema = new mongoose.Schema({
  key: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

counterSchema.plugin(tenantPlugin);
counterSchema.index({ tenantId: 1, key: 1 }, { unique: true });

module.exports = mongoose.model('Counter', counterSchema);