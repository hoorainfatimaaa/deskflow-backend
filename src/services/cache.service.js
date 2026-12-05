const { redis } = require('../config/redis');
const { getTenantId } = require('../utils/tenantContext');
const logger = require('../utils/logger');

const TTL_SECONDS = 60;
const OP_TIMEOUT_MS = 300;

// Never let a Redis call hang a request
function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('redis timeout')), OP_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const setKey = (tenantId) => `cachekeys:${tenantId}`;

async function get(key) {
  try {
    return await withTimeout(redis.get(key));
  } catch (err) {
    logger.warn({ msg: err.message }, 'cache get skipped');
    return null;
  }
}

async function set(key, tenantId, value) {
  try {
    await withTimeout(redis.setEx(key, TTL_SECONDS, value));
    await withTimeout(redis.sAdd(setKey(tenantId), key));
    await withTimeout(redis.expire(setKey(tenantId), TTL_SECONDS * 2));
  } catch (err) {
    logger.warn({ msg: err.message }, 'cache set skipped');
  }
}

// Deletes every cached entry of ONE tenant (tickets lists and stats)
async function invalidateTenant(tenantId = getTenantId()) {
  if (!tenantId) return;
  try {
    const keys = await withTimeout(redis.sMembers(setKey(tenantId)));
    if (keys.length) await withTimeout(redis.del(keys));
    await withTimeout(redis.del(setKey(tenantId)));
  } catch (err) {
    logger.warn({ msg: err.message }, 'cache invalidate skipped');
  }
}

module.exports = { get, set, invalidateTenant };