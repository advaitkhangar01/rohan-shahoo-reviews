/**
 * Buildnest Review Controller
 * Validates requests and invokes review service.
 */

const reviewService = require('../services/review.service');

class ReviewController {
  /**
   * GET /api/reviews
   * Optional query param: category
   */
  async getReviews(req, res, next) {
    try {
      const { category } = req.query;
      const reviews = await reviewService.getAvailableReviews(category);
      res.json({
        success: true,
        count: reviews.length,
        reviews
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/reviews/categories
   */
  async getCategories(req, res, next) {
    try {
      const categories = await reviewService.getCategories();
      res.json({
        success: true,
        categories
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/reviews/:reviewCode/use
   * Body: { "copied": true }
   */
  async useReview(req, res, next) {
    try {
      const { reviewCode } = req.params;
      const { copied } = req.body || {};

      // Security check: Must explicitly confirm clipboard copy
      if (copied !== true) {
        return res.status(400).json({
          success: false,
          message: 'Copy confirmation required. Set { copied: true }.'
        });
      }

      if (!reviewCode || typeof reviewCode !== 'string' || reviewCode.trim().length > 30) {
        return res.status(400).json({
          success: false,
          message: 'Invalid review code supplied.'
        });
      }

      const outcome = await reviewService.markAsUsed(reviewCode);
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new ReviewController();
