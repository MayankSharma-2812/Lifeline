/**
 * @file cacheService.test.js
 * @description Jest unit tests for Redis cache-aside, version invalidation,
 * fail-open behavior on Redis errors, matchingService caching, and aiService explanation caching.
 */

const mockRedis = {
  get: jest.fn(),
  set: jest.fn(),
  incr: jest.fn(),
  del: jest.fn(),
};

jest.mock('../src/config/redis', () => ({
  getRedis: jest.fn(() => mockRedis),
}));

const mockAggregate = jest.fn();
jest.mock('../src/models/User', () => ({
  aggregate: (...args) => mockAggregate(...args),
}));

const { getRedis } = require('../src/config/redis');
const {
  cacheAside,
  getCacheVersion,
  bumpCacheVersion,
  delCache,
} = require('../src/services/cacheService');
const { createCacheMiddleware } = require('../src/middleware/cache');
const { findCandidates } = require('../src/services/matchingService');
const { explainMatch } = require('../src/services/aiService');

describe('cacheService — cacheAside & version invalidation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getRedis.mockImplementation(() => mockRedis);
  });

  test('cache hit returns cached value without invoking loader', async () => {
    mockRedis.get.mockResolvedValueOnce({ cached: true });
    const loader = jest.fn().mockResolvedValue({ fresh: true });

    const result = await cacheAside('test:key', 30, loader);

    expect(result).toEqual({ cached: true });
    expect(loader).not.toHaveBeenCalled();
    expect(mockRedis.set).not.toHaveBeenCalled();
  });

  test('cache miss invokes loader and stores result with TTL', async () => {
    mockRedis.get.mockResolvedValueOnce(null);
    mockRedis.set.mockResolvedValueOnce('OK');
    const loader = jest.fn().mockResolvedValue([{ id: 1 }]);

    const result = await cacheAside('test:miss', 30, loader);

    expect(result).toEqual([{ id: 1 }]);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(mockRedis.set).toHaveBeenCalledWith('test:miss', [{ id: 1 }], { ex: 30 });
  });

  test('Redis failure on GET or SET still returns loader result (fail-open)', async () => {
    mockRedis.get.mockRejectedValueOnce(new Error('Redis connection timeout'));
    mockRedis.set.mockRejectedValueOnce(new Error('Redis write error'));
    const loader = jest.fn().mockResolvedValue('live-data');

    const result = await cacheAside('test:fail', 30, loader);

    expect(result).toBe('live-data');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('getRedis() throwing still returns loader result', async () => {
    getRedis.mockImplementation(() => {
      throw new Error('Redis not initialised');
    });
    const loader = jest.fn().mockResolvedValue('fallback-ok');

    const result = await cacheAside('test:uninit', 30, loader);
    expect(result).toBe('fallback-ok');
  });

  test('bumpCacheVersion increments version and invalidates matchingService cache key', async () => {
    const location = { type: 'Point', coordinates: [75.8, 26.9] };
    const candidatesV0 = [{ donorProfileId: 'd1', bloodGroup: 'O+' }];
    const candidatesV1 = [{ donorProfileId: 'd2', bloodGroup: 'O+' }];

    // Version 0 miss -> populates cache
    mockRedis.get
      .mockResolvedValueOnce(null) // getCacheVersion -> 0
      .mockResolvedValueOnce(null); // cacheAside -> miss
    mockAggregate.mockResolvedValueOnce(candidatesV0);

    const first = await findCandidates(location, 'O+');
    expect(first).toEqual(candidatesV0);
    expect(mockRedis.set).toHaveBeenCalledWith(
      'matches:v0:O+:75.8:26.9:50000',
      candidatesV0,
      { ex: 30 }
    );

    // Bump version on donor status change
    mockRedis.incr.mockResolvedValueOnce(1);
    const nextVer = await bumpCacheVersion();
    expect(nextVer).toBe(1);
    expect(mockRedis.incr).toHaveBeenCalledWith('matches:version');

    // Version 1 miss -> uses new versioned key instead of stale v0 key
    mockRedis.get
      .mockResolvedValueOnce(1) // getCacheVersion -> 1
      .mockResolvedValueOnce(null); // cacheAside -> miss on v1 key
    mockAggregate.mockResolvedValueOnce(candidatesV1);

    const second = await findCandidates(location, 'O+');
    expect(second).toEqual(candidatesV1);
    expect(mockRedis.set).toHaveBeenLastCalledWith(
      'matches:v1:O+:75.8:26.9:50000',
      candidatesV1,
      { ex: 30 }
    );
  });

  test('getCacheVersion returns 0 when Redis fails', async () => {
    mockRedis.get.mockRejectedValueOnce(new Error('down'));
    await expect(getCacheVersion()).resolves.toBe(0);
  });
});

describe('aiService.explainMatch — caching & no-fallback-cache guarantee', () => {
  const originalKey = process.env.OPENROUTER_API_KEY;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    getRedis.mockImplementation(() => mockRedis);
  });

  afterEach(() => {
    process.env.OPENROUTER_API_KEY = originalKey;
    global.fetch = originalFetch;
  });

  test('caches successful LLM explanation with 1h TTL and returns cached on hit', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'Close O- donor with high reliability.' } }],
      }),
    });

    const match = { bloodGroup: 'O-', distanceMetres: 2400, reliabilityScore: 95 };

    // Miss
    mockRedis.get.mockResolvedValueOnce(null);
    const first = await explainMatch(match, 'A+');
    expect(first).toBe('Close O- donor with high reliability.');
    expect(mockRedis.set).toHaveBeenCalledWith(
      'explain:O-:2.4:95:A+',
      'Close O- donor with high reliability.',
      { ex: 3600 }
    );

    // Hit
    mockRedis.get.mockResolvedValueOnce('Close O- donor with high reliability.');
    const second = await explainMatch(match, 'A+');
    expect(second).toBe('Close O- donor with high reliability.');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('never caches deterministic fallback when LLM fails', async () => {
    process.env.OPENROUTER_API_KEY = '';
    mockRedis.get.mockResolvedValueOnce(null);

    const match = { bloodGroup: 'B+', distanceMetres: 1500, reliabilityScore: 88 };
    const result = await explainMatch(match, 'AB+');

    expect(result).toContain('B+ donor 1.5 km away');
    expect(mockRedis.set).not.toHaveBeenCalled();
  });
});

describe('delCache & createCacheMiddleware — HTTP Redis cache', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getRedis.mockImplementation(() => mockRedis);
  });

  test('delCache deletes key and fails open on Redis error', async () => {
    mockRedis.del.mockResolvedValueOnce(1);
    await delCache('some:key');
    expect(mockRedis.del).toHaveBeenCalledWith('some:key');

    mockRedis.del.mockRejectedValueOnce(new Error('redis down'));
    await expect(delCache('some:key')).resolves.toBeUndefined();
  });

  test('createCacheMiddleware sets X-Cache: MISS on miss and X-Cache: HIT on hit', async () => {
    const mw = createCacheMiddleware({ ttlSeconds: 30, keyPrefix: 'http:matches' });

    // Miss
    mockRedis.get.mockResolvedValueOnce(2).mockResolvedValueOnce(null);
    mockRedis.set.mockResolvedValueOnce('OK');

    const req = { originalUrl: '/api/v1/requests/req1/matches' };
    const headers = {};
    const jsonMock = jest.fn();
    const resMiss = {
      statusCode: 200,
      setHeader: (k, v) => { headers[k] = v; },
      status: () => resMiss,
      json: jsonMock,
    };
    const next = jest.fn();

    await mw(req, resMiss, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(headers['X-Cache']).toBe('MISS');
    resMiss.json({ candidates: [{ id: 'd1' }] });
    expect(mockRedis.set).toHaveBeenCalledWith(
      'http:matches:v2:/api/v1/requests/req1/matches',
      { candidates: [{ id: 'd1' }] },
      { ex: 30 }
    );

    // Hit
    mockRedis.get.mockResolvedValueOnce(2).mockResolvedValueOnce({ candidates: [{ id: 'd1' }] });
    const hitHeaders = {};
    const hitJson = jest.fn();
    const resHit = {
      setHeader: (k, v) => { hitHeaders[k] = v; },
      status: () => resHit,
      json: hitJson,
    };
    const nextHit = jest.fn();

    await mw(req, resHit, nextHit);
    expect(nextHit).not.toHaveBeenCalled();
    expect(hitHeaders['X-Cache']).toBe('HIT');
    expect(hitJson).toHaveBeenCalledWith({ candidates: [{ id: 'd1' }] });
  });
});
