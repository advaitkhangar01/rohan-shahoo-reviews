-- ==============================================================================
-- Buildnest Review Suggestions Schema
-- Database: PostgreSQL 14+
-- Table: review_suggestions
-- ==============================================================================

CREATE TABLE IF NOT EXISTS review_suggestions (
    id BIGSERIAL PRIMARY KEY,
    review_code VARCHAR(30) UNIQUE NOT NULL,
    serial_number INTEGER NOT NULL,
    category VARCHAR(100) NOT NULL,
    writing_style VARCHAR(50),
    review_text TEXT NOT NULL,
    word_count INTEGER,
    is_used BOOLEAN NOT NULL DEFAULT FALSE,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_review_usage_state CHECK ((is_used = FALSE AND used_at IS NULL) OR (is_used = TRUE AND used_at IS NOT NULL)),
    CONSTRAINT chk_serial_positive CHECK (serial_number > 0)
);

-- Indexes for lightning-fast queries and concurrency
CREATE INDEX IF NOT EXISTS idx_review_suggestions_is_used ON review_suggestions (is_used);
CREATE INDEX IF NOT EXISTS idx_review_suggestions_category ON review_suggestions (category);
CREATE INDEX IF NOT EXISTS idx_review_suggestions_review_code ON review_suggestions (review_code);
CREATE INDEX IF NOT EXISTS idx_review_suggestions_avail_cat ON review_suggestions (is_used, category, serial_number);
