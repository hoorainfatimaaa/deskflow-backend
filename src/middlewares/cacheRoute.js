const cache = require('../services/cache.service');

function cacheRoute(namespace) {
  return async (req, res, next) => {
    const scope = req.auth.role === 'customer' ? `u:${req.auth.userId}` : 'all';
    const query = JSON.stringify(
      Object.entries(req.validatedQuery || {}).sort(([a], [b]) => a.localeCompare(b))
    );
    const key = `cache:${namespace}:${req.auth.tenantId}:${scope}:${query}`;

    const cached = await cache.get(key);
    if (cached !== null) {
      res.set('X-Cache', 'HIT');
      return res.type('json').send(cached);
    }

    res.set('X-Cache', 'MISS');
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode === 200) {
        cache.set(key, req.auth.tenantId, JSON.stringify(body)); // fire and forget
      }
      return originalJson(body);
    };
    next();
  };
}

module.exports = cacheRoute;