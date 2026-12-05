const { redis } = require('../config/redis');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

const LIMIT = 5;
const WINDOW_SECONDS = 60;

async function loginRateLimit(req, res, next) {
  const key = `rl:login:${req.ip}:${req.body.email}`;

  let count;
  let ttl;
  try {
    count = await redis.incr(key);
    ttl = await redis.ttl(key);
    if (ttl < 0) {
      await redis.expire(key, WINDOW_SECONDS);
      ttl = WINDOW_SECONDS;
    }
  } catch (err) {
    logger.warn({ msg: err.message }, 'rate limiter skipped (redis down)');
    return next(); // fail open
  }

  res.set('X-RateLimit-Limit', String(LIMIT));
  res.set('X-RateLimit-Remaining', String(Math.max(0, LIMIT - count)));

  if (count > LIMIT) {
    res.set('Retry-After', String(ttl));
    throw AppError.tooMany(`Too many login attempts. Try again in ${ttl} seconds.`);
  }
  next();
}

module.exports = loginRateLimit;