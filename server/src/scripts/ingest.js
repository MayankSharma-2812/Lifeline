/**
 * @file ingest.js
 * @description Embeds official NBTC/CDSCO blood-donor eligibility chunks via OpenRouter
 * and upserts them into MongoDB (KnowledgeChunk). Run via `npm run ingest`.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const KnowledgeChunk = require('../models/KnowledgeChunk');
const { ELIGIBILITY_GUIDELINES } = require('../data/eligibilityGuidelines');
const { embedText } = require('../services/eligibilityService');

async function ingest() {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error('OPENROUTER_API_KEY not set');
  }

  await connectDB();

  let count = 0;
  for (const chunk of ELIGIBILITY_GUIDELINES) {
    const embedding = await embedText(`${chunk.title}: ${chunk.text}`);
    await KnowledgeChunk.findOneAndUpdate(
      { chunkId: chunk.chunkId },
      { ...chunk, embedding },
      { upsert: true, new: true }
    );
    count += 1;
    // eslint-disable-next-line no-console
    console.log(`[ingest] upserted ${chunk.chunkId} (${embedding.length} dims)`);
  }

  // eslint-disable-next-line no-console
  console.log(`[ingest] completed: ${count} chunks upserted`);
  await mongoose.connection.close(false);
}

ingest().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[ingest] failed:', err.message);
  process.exit(1);
});
