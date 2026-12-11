/**
 * @file KnowledgeChunk.js
 * @description Mongoose model storing embedded NBTC/CDSCO blood-donor eligibility chunks for RAG retrieval.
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
