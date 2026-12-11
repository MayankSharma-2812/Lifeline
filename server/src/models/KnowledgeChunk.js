/**
 * @file KnowledgeChunk.js
 * @description Mongoose model storing embedded NBTC/CDSCO blood-donor eligibility chunks for RAG retrieval.
 *
 * Concepts demonstrated in this file:
 * - RAG — embeddings & vector retrieval: Persisting text chunks, source URLs, and embedding vectors in MongoDB
 */
const mongoose = require('mongoose');

const knowledgeChunkSchema = new mongoose.Schema(
  {
    chunkId:    { type: String, required: true, unique: true },
    title:      { type: String, required: true },
    text:       { type: String, required: true },
    sourceName: { type: String, required: true },
    sourceUrl:  { type: String, required: true },
    embedding:  { type: [Number], required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('KnowledgeChunk', knowledgeChunkSchema);
