/**
 * @file cache.js
 * @description Express response-caching middleware backed by Upstash Redis.
 * Sets X-Cache: HIT | MISS headers and fails open when Redis is unavailable.
 *
 * Concepts demonstrated in this file:
 * - Caching with Redis: HTTP response cache middleware with versioned keys, TTL expiration, and X-Cache headers
 * - Middleware: Express request/response interception pattern
 */
const { getRedis } = require('../config/redis');
const { getCacheVersion } = require('../services/cacheService');

/**
 * Creates an Express middleware that caches 200 JSON responses in Upstash Redis.
 *
 * @param {{ ttlSeconds?: number, keyPrefix?: string }} [options]
 * @returns {import('express').RequestHandler}
 */
function createCacheMiddleware({ ttlSeconds = 30, keyPrefix = 'http:matches' } = {}) {
  return async function redisCacheMiddleware(req, res, next) {
    let cacheKey;
    try {
      const version = await getCacheVersion();
      cacheKey = `${keyPrefix}:v${version}:${req.originalUrl}`;
      const cached = await getRedis().get(cacheKey);
      if (cached !== null && cached !== undefined) {
        res.setHeader('X-Cache', 'HIT');
        return res.status(200).json(cached);
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('[cacheMiddleware] GET failed:', err.message);
    }

    res.setHeader('X-Cache', 'MISS');
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (cacheKey && res.statusCode === 200 && body !== null && body !== undefined) {
        try {
          Promise.resolve(getRedis().set(cacheKey, body, { ex: ttlSeconds })).catch((err) => {
            // eslint-disable-next-line no-console
            console.warn('[cacheMiddleware] SET failed:', err.message);
          });
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn('[cacheMiddleware] SET failed:', err.message);
        }
      }
      return originalJson(body);
    };

    return next();
  };
}

module.exports = { createCacheMiddleware };
