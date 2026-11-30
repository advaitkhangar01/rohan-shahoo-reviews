/**
 * Buildnest Review Routes
 * Defines /api/reviews endpoints.
 */

const express = require('express');
const router = express.Router();
const reviewController = require('../controllers/review.controller');
const { copyLimiter } = require('../middleware/rateLimiter');

// GET /api/reviews - Get available suggestions
router.get('/', (req, res, next) => reviewController.getReviews(req, res, next));

// GET /api/reviews/categories - Get categories with available counts
router.get('/categories', (req, res, next) => reviewController.getCategories(req, res, next));

// POST /api/reviews/:reviewCode/use - Record suggestion copy and atomically mark as used
router.post('/:reviewCode/use', copyLimiter, (req, res, next) => reviewController.useReview(req, res, next));

module.exports = router;
