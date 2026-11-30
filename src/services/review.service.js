/**
 * Buildnest Review Service
 * Handles database operations for review suggestions.
 * Strict atomic updates for concurrency and zero duplicate consumption.
 */

const db = require('../config/database');

class ReviewService {
  /**
   * Fetch all available (unused) review suggestions, optionally filtered by category.
   * @param {string} [category]
   * @returns {Promise<Array>}
   */
  async getAvailableReviews(category) {
    let sql = `
      SELECT 
        review_code AS "reviewCode",
        serial_number AS "serialNumber",
        category,
        writing_style AS "writingStyle",
        review_text AS "reviewText",
        word_count AS "wordCount"
      FROM review_suggestions
      WHERE is_used = FALSE
    `;
    const params = [];

    if (category && category.trim() !== '' && category.toLowerCase() !== 'all') {
      params.push(category.trim());
      sql += ` AND LOWER(category) = LOWER($${params.length})`;
    }

    sql += ` ORDER BY serial_number ASC;`;

    const { rows } = await db.query(sql, params);
    return rows;
  }

  /**
   * Fetch distinct categories with count of available suggestions.
   * @returns {Promise<Array>}
   */
  async getCategories() {
    const sql = `
      SELECT 
        category,
        COUNT(*) FILTER (WHERE is_used = FALSE) AS available_count,
        COUNT(*) AS total_count
      FROM review_suggestions
      GROUP BY category
      ORDER BY MIN(serial_number) ASC;
    `;
    const { rows } = await db.query(sql);
    return rows.map(r => ({
      name: r.category,
      availableCount: parseInt(r.available_count, 10),
      totalCount: parseInt(r.total_count, 10)
    }));
  }

  /**
   * Atomically mark a suggestion as used.
   * @param {string} reviewCode
   * @returns {Promise<{ status: number, body: object }>}
   */
  async markAsUsed(reviewCode) {
    if (!reviewCode || typeof reviewCode !== 'string') {
      return {
        status: 400,
        body: { success: false, message: 'Invalid or missing review code.' }
      };
    }

    const cleanCode = reviewCode.trim();

    // 1. Atomic conditional update
    const updateSql = `
      UPDATE review_suggestions
      SET 
        is_used = TRUE,
        used_at = NOW()
      WHERE review_code = $1
        AND is_used = FALSE
      RETURNING review_code, serial_number, category;
    `;

    const result = await db.query(updateSql, [cleanCode]);

    if (result.rowCount === 1) {
      return {
        status: 200,
        body: {
          success: true,
          message: 'Suggestion recorded as used.',
          consumed: result.rows[0]
        }
      };
    }

    // 2. Row count was 0 - inspect whether already used or not found
    const checkSql = `
      SELECT is_used, used_at FROM review_suggestions WHERE review_code = $1;
    `;
    const checkResult = await db.query(checkSql, [cleanCode]);

    if (checkResult.rowCount === 0) {
      return {
        status: 404,
        body: {
          success: false,
          message: 'Review suggestion not found.'
        }
      };
    }

    // Already consumed by another visitor
    return {
      status: 409,
      body: {
        success: false,
        message: 'This suggestion is no longer available.'
      }
    };
  }
}

module.exports = new ReviewService();
