/**
 * @file cacheService.js
 * @description Cache-aside helper and versioned key invalidation using Upstash Redis.
 * Fails open: if Redis is unavailable or errors, callers still receive loader results.
 *
 * Concepts demonstrated in this file:
 * - Caching with Redis: Cache-aside (GET/SET with TTL), versioned key invalidation (INCR), and fail-open resilience
 */
const { getRedis } = require('../config/redis');

const MATCHES_VERSION_KEY = 'matches:version';

/**
 * Cache-aside pattern: GET key, on miss invoke loader, SET with TTL.
 * Never caches null or undefined values. Fails open on Redis errors.
 *
 * @template T
 * @param {string} key - Redis cache key.
 * @param {number} ttlSeconds - Time-to-live in seconds.
 * @param {() => Promise<T>} loader - Async function to compute value on cache miss.
 * @returns {Promise<T>} Cached or freshly loaded value.
 */
async function cacheAside(key, ttlSeconds, loader) {
  let redis;
  try {
    redis = getRedis();
    const cached = await redis.get(key);
    if (cached !== null && cached !== undefined) {
      return cached;
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[cache] GET failed for ${key}:`, err.message);
  }

  const value = await loader();

  if (redis && value !== null && value !== undefined) {
    try {
      await redis.set(key, value, { ex: ttlSeconds });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(`[cache] SET failed for ${key}:`, err.message);
    }
  }

  return value;
}

/**
 * Reads the current integer version for a cache namespace.
 * Returns 0 if unset or if Redis is unavailable.
 *
 * @param {string} [versionKey=MATCHES_VERSION_KEY]
 * @returns {Promise<number>}
 */
async function getCacheVersion(versionKey = MATCHES_VERSION_KEY) {
  try {
    const val = await getRedis().get(versionKey);
    return val ? Number(val) : 0;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[cache] version GET failed for ${versionKey}:`, err.message);
    return 0;
  }
}

/**
 * Atomically increments the version key (INCR) to invalidate versioned caches.
 * Fails open on Redis errors so mutations still succeed.
 *
 * @param {string} [versionKey=MATCHES_VERSION_KEY]
 * @returns {Promise<number|null>}
 */
async function bumpCacheVersion(versionKey = MATCHES_VERSION_KEY) {
  try {
    return await getRedis().incr(versionKey);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[cache] version INCR failed for ${versionKey}:`, err.message);
    return null;
  }
}

/**
 * Deletes a key from Redis. Fails open on Redis errors.
 *
 * @param {string} key
 * @returns {Promise<void>}
 */
async function delCache(key) {
  try {
    await getRedis().del(key);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[cache] DEL failed for ${key}:`, err.message);
  }
}

module.exports = {
  MATCHES_VERSION_KEY,
  cacheAside,
  getCacheVersion,
  bumpCacheVersion,
  delCache,
};
