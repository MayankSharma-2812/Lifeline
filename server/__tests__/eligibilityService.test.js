/**
 * @file eligibilityService.test.js
 * @description Jest tests for RAG eligibility retrieval ranking, no-match handling,
 * missing API key / empty KB 503 responses, and /api/v1/eligibility/ask route validation.
 */

const request = require('supertest');
const jwt = require('jsonwebtoken');

const mockFind = jest.fn();
jest.mock('../src/models/KnowledgeChunk', () => ({
  find: () => ({ lean: mockFind }),
}));

const app = require('../src/app');
const {
  cosineSimilarity,
  rankChunks,
  askEligibility,
} = require('../src/services/eligibilityService');

describe('eligibilityService — vector similarity & ranking', () => {
  test('cosineSimilarity returns 1 for identical vectors and 0 for orthogonal/invalid', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
  });

  test('rankChunks returns top 3 chunks above minScore sorted descending', () => {
    const query = [1, 0, 0];
    const chunks = [
      { chunkId: 'c1', embedding: [0.6, 0.8, 0] },   // score 0.6
      { chunkId: 'c2', embedding: [0.9, 0.1, 0] },   // highest
      { chunkId: 'c3', embedding: [0.1, 0.99, 0] },  // below 0.25
      { chunkId: 'c4', embedding: [0.8, 0.6, 0] },   // score 0.8
      { chunkId: 'c5', embedding: [0.99, 0.05, 0] }, // top
    ];

    const ranked = rankChunks(query, chunks, { topK: 3, minScore: 0.25 });

    expect(ranked).toHaveLength(3);
    expect(ranked.map((c) => c.chunkId)).toEqual(['c5', 'c2', 'c4']);
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
    expect(ranked[1].score).toBeGreaterThan(ranked[2].score);
  });
});

describe('eligibilityService — askEligibility edge cases', () => {
  const originalKey = process.env.OPENROUTER_API_KEY;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    process.env.OPENROUTER_API_KEY = originalKey;
    global.fetch = originalFetch;
  });

  test('throws 503 when OPENROUTER_API_KEY is missing', async () => {
    process.env.OPENROUTER_API_KEY = '';
    await expect(askEligibility('Can I donate at age 20?')).rejects.toMatchObject({
      status: 503,
    });
  });

  test('throws 503 when knowledge base is empty', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    mockFind.mockResolvedValueOnce([]);

    await expect(askEligibility('Can I donate at age 20?')).rejects.toMatchObject({
      status: 503,
    });
  });

  test('returns no-match message without calling chat model when nothing is relevant', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    mockFind.mockResolvedValueOnce([
      {
        chunkId: 'nbtc-age',
        title: 'Age',
        text: 'Age 18-65',
        sourceName: 'NBTC',
        sourceUrl: 'https://nbtc.naco.gov.in/',
        embedding: [0, 1, 0],
      },
    ]);

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: [{ embedding: [1, 0, 0] }], // orthogonal -> cosine 0 < minScore
      }),
    });

    const result = await askEligibility('What is the capital of France?');

    expect(result.relevant).toBe(false);
    expect(result.sources).toEqual([]);
    expect(result.answer).toMatch(/No relevant/i);
    // Only embeddings endpoint called; chat completions was NOT called
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toContain('/embeddings');
  });

  test('returns grounded answer and sources when relevant chunks match', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    mockFind.mockResolvedValueOnce([
      {
        chunkId: 'nbtc-age',
        title: 'Age and Weight',
        text: '18 to 65 years, minimum 45 kg.',
        sourceName: 'NBTC',
        sourceUrl: 'https://nbtc.naco.gov.in/',
        embedding: [0.95, 0.05],
      },
    ]);

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [{ embedding: [1, 0] }] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: 'Yes, donors aged 18 to 65 weighing at least 45 kg may donate.' } }],
        }),
      });

    const result = await askEligibility('What is the minimum age and weight?');

    expect(result.relevant).toBe(true);
    expect(result.answer).toContain('18 to 65');
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].sourceUrl).toBe('https://nbtc.naco.gov.in/');
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
});

describe('POST /api/v1/eligibility/ask — route auth, validation & 503', () => {
  const originalSecret = process.env.JWT_SECRET;
  const originalKey = process.env.OPENROUTER_API_KEY;

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-jwt-secret';
  });

  afterEach(() => {
    process.env.JWT_SECRET = originalSecret;
    process.env.OPENROUTER_API_KEY = originalKey;
  });

  test('returns 401 without Authorization header', async () => {
    const res = await request(app)
      .post('/api/v1/eligibility/ask')
      .send({ question: 'Can I donate blood?' });

    expect(res.status).toBe(401);
  });

  test('returns 400 when question is missing or too short', async () => {
    const token = jwt.sign({ userId: 'user-1' }, process.env.JWT_SECRET);
    const res = await request(app)
      .post('/api/v1/eligibility/ask')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'hi' });

    expect(res.status).toBe(400);
  });

  test('returns 503 when OPENROUTER_API_KEY is missing', async () => {
    process.env.OPENROUTER_API_KEY = '';
    const token = jwt.sign({ userId: 'user-1' }, process.env.JWT_SECRET);
    const res = await request(app)
      .post('/api/v1/eligibility/ask')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'What is the minimum hemoglobin required?' });

    expect(res.status).toBe(503);
  });
});
