/**
 * @file eligibility.js
 * @description Express route for the RAG blood-donor eligibility assistant.
 *
 * Concepts demonstrated in this file:
 * - RAG — embeddings & vector retrieval: Authenticated, validated, rate-limited POST /api/v1/eligibility/ask endpoint
 */
const { Router } = require('express');
const { body, validationResult } = require('express-validator');
const { authenticate } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimiter');
const { askEligibility } = require('../services/eligibilityService');

const router = Router();
const eligibilityLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 30,
  prefix: 'eligibility',
});

// POST /api/v1/eligibility/ask
router.post(
  '/ask',
  authenticate,
  eligibilityLimiter,
  [
    body('question')
      .isString()
      .trim()
      .isLength({ min: 3, max: 500 })
      .withMessage('question must be between 3 and 500 characters'),
  ],
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    try {
      const result = await askEligibility(req.body.question);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
