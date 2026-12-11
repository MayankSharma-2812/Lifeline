/**
 * @file eligibilityService.js
 * @description RAG eligibility assistant service: embeds queries via OpenRouter,
 * ranks NBTC/CDSCO KnowledgeChunk documents by cosine similarity, and generates grounded answers.
 *
 * Concepts demonstrated in this file:
 * - RAG — embeddings & vector retrieval: OpenRouter text-embedding-3-small embeddings, cosine similarity ranking, top-k threshold retrieval, and grounded LLM generation
 */
const KnowledgeChunk = require('../models/KnowledgeChunk');

const EMBEDDING_MODEL = 'openai/text-embedding-3-small';
const DEFAULT_CHAT_MODEL = 'openai/gpt-4o-mini';
const DEFAULT_TOP_K = 3;
const DEFAULT_MIN_SCORE = 0.25;
const API_TIMEOUT_MS = 12_000;

/**
 * Generates an embedding vector for the given text via OpenRouter /api/v1/embeddings.
 *
 * @param {string} text
 * @returns {Promise<number[]>}
 */
async function embedText(text) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    throw Object.assign(new Error('OPENROUTER_API_KEY not configured'), { status: 503 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const res = await fetch('https://openrouter.ai/api/v1/embeddings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://lifeline-app.vercel.app',
        'X-Title': 'LifeLine',
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: text,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`OpenRouter embeddings HTTP ${res.status}: ${errText.slice(0, 120)}`);
    }

    const data = await res.json();
    const embedding = data.data?.[0]?.embedding;
    if (!Array.isArray(embedding) || embedding.length === 0) {
      throw new Error('OpenRouter returned an empty embedding');
    }
    return embedding;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Computes cosine similarity between two numeric vectors.
 * Returns 0 for mismatched, empty, or zero-norm vectors.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number}
 */
function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Ranks knowledge chunks by cosine similarity to the query embedding,
 * keeping only the top K above minScore.
 *
 * @param {number[]} queryEmbedding
 * @param {Array<{ embedding: number[] }>} chunks
 * @param {{ topK?: number, minScore?: number }} [options]
 * @returns {Array}
 */
function rankChunks(queryEmbedding, chunks, { topK = DEFAULT_TOP_K, minScore = DEFAULT_MIN_SCORE } = {}) {
  return chunks
    .map((chunk) => ({
      ...chunk,
      score: cosineSimilarity(queryEmbedding, chunk.embedding),
    }))
    .filter((chunk) => chunk.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/**
 * Calls OpenRouter chat completions with the retrieved guideline chunks as context.
 *
 * @param {string} question
 * @param {Array} chunks
 * @returns {Promise<string>}
 */
async function _generateGroundedAnswer(question, chunks) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    throw Object.assign(new Error('OPENROUTER_API_KEY not configured'), { status: 503 });
  }

  const contextBlock = chunks
    .map((c, idx) => `[${idx + 1}] ${c.title} (${c.sourceName} — ${c.sourceUrl}):\n${c.text}`)
    .join('\n\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://lifeline-app.vercel.app',
        'X-Title': 'LifeLine',
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL || DEFAULT_CHAT_MODEL,
        messages: [
          {
            role: 'system',
            content:
              'You are a blood-donor eligibility assistant for India. Answer the user question using ONLY the provided NBTC/CDSCO guideline excerpts. Do not invent medical rules. Be concise and clear, and note that final eligibility is determined by the blood center Medical Officer.',
          },
          {
            role: 'user',
            content: `Context:\n${contextBlock}\n\nQuestion: ${question}`,
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`OpenRouter chat HTTP ${res.status}: ${errText.slice(0, 120)}`);
    }

    const data = await res.json();
    const answer = data.choices?.[0]?.message?.content?.trim();
    if (!answer) throw new Error('OpenRouter returned an empty answer');
    return answer;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Answers a blood-donor eligibility question using RAG over ingested NBTC/CDSCO chunks.
 *
 * @param {string} question
 * @returns {Promise<{ answer: string, sources: Array, relevant: boolean }>}
 */
async function askEligibility(question) {
  if (!process.env.OPENROUTER_API_KEY) {
    throw Object.assign(
      new Error('Eligibility assistant unavailable: OPENROUTER_API_KEY not configured'),
      { status: 503 }
    );
  }

  const chunks = await KnowledgeChunk.find({}).lean();
  if (!chunks.length) {
    throw Object.assign(
      new Error('Eligibility knowledge base is empty. Run npm run ingest first.'),
      { status: 503 }
    );
  }

  const queryEmbedding = await embedText(question);
  const topChunks = rankChunks(queryEmbedding, chunks);

  if (topChunks.length === 0) {
    return {
      answer:
        'No relevant NBTC/CDSCO blood-donor eligibility guidelines were found for your question. Please consult a licensed blood center Medical Officer.',
      sources: [],
      relevant: false,
    };
  }

  const answer = await _generateGroundedAnswer(question, topChunks);
  const sources = topChunks.map((c) => ({
    chunkId: c.chunkId,
    title: c.title,
    sourceName: c.sourceName,
    sourceUrl: c.sourceUrl,
    score: Number(c.score.toFixed(4)),
  }));

  return { answer, sources, relevant: true };
}

module.exports = {
  embedText,
  cosineSimilarity,
  rankChunks,
  askEligibility,
};
