const mongoose = require('mongoose');
const { getTenantId } = require('../../utils/tenantContext');

const QUERY_OPS = [
  'find', 'findOne', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace',
  'updateOne', 'updateMany', 'replaceOne', 'deleteOne', 'deleteMany',
  'countDocuments', 'distinct',
];

function requireTenant(label) {
  const tenantId = getTenantId();
  if (!tenantId) {
    throw new Error(`Tenant context missing for ${label}. Use authenticate or skipTenant.`);
  }
  return tenantId;
}

module.exports = function tenantPlugin(schema) {
  if (!schema.path('tenantId')) {
    schema.add({
      tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    });
  }

  // 1) Every query is forced into the caller's tenant
  schema.pre(QUERY_OPS, { document: false, query: true }, function () {
    if (this.getOptions().skipTenant) return;
    const tenantId = requireTenant(`${this.model.modelName}.${this.op}`);
    this.setQuery({ ...this.getQuery(), tenantId });

    // tenantId can never be changed through an update
    const update = this.getUpdate();
    if (update && !Array.isArray(update)) {
      delete update.tenantId;
      if (update.$set) delete update.$set.tenantId;
    }
  });

  // 2) Every new document gets the tenant from the token
  schema.pre('validate', function () {
    const tenantId = getTenantId();
    if (tenantId) {
      if (this.isNew) this.tenantId = tenantId;
      else if (this.isModified('tenantId')) throw new Error('tenantId is immutable');
    } else if (!this.tenantId) {
      throw new Error(`Tenant context missing for ${this.constructor.modelName}.save`);
    }
  });

  // 3) Aggregations (used for stats) are scoped too
  schema.pre('aggregate', function () {
    if (this.options?.skipTenant) return;
    const tenantId = requireTenant(`${this.model().modelName}.aggregate`);
    this.pipeline().unshift({ $match: { tenantId: new mongoose.Types.ObjectId(tenantId) } });
  });

  // 4) Consistent JSON output (id instead of _id) unless the model set its own
  if (!schema.get('toJSON')) {
    schema.set('toJSON', {
      transform: (doc, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    });
  }
};