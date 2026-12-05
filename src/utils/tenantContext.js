const { AsyncLocalStorage } = require('async_hooks');

const storage = new AsyncLocalStorage();

const runWithTenant = (tenantId, fn) => storage.run({ tenantId }, fn);
const getTenantId = () => storage.getStore()?.tenantId;

module.exports = { runWithTenant, getTenantId };