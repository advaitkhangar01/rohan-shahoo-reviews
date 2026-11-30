# Technical Audit Report 02: Database Integrity & Excel Fidelity

**Audit Target**: PostgreSQL Database Schema & Review Data Integrity  
**Audit Date**: November 30, 2026  
**Auditor**: Antigravity Technical Audit Engine  
**Status**: VERIFIED & AUDITED  

---

## 1. Executive Summary

A comprehensive audit of the database schema, data fidelity, constraints, and query safety was executed. Database validation was conducted against both the primary schema definitions (`database/schema.sql`, `database/seed.sql`) and an isolated PostgreSQL 18 test database (`buildnest_test_audit`).

**Key Takeaways**:
- **100% Data Fidelity**: All 50 review suggestions from `Buildnest_Genuine_Review_Suggestions_50.xlsx` match the database records cell-for-cell without corruption, omissions, or fabrication.
- **Atomic Concurrency**: Conditional `UPDATE` logic guarantees that each suggestion is consumed at most once.
- **SQL Safety**: Parameterized queries are strictly utilized across all application database calls; no raw SQL string concatenation exists.

---

## 2. Schema & Constraint Analysis

### 2.1 Table Structure (`review_suggestions`)

```sql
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
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 2.2 Index & Constraint Audit

| Object Name | Type | Target Columns | Audit Verdict | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `review_suggestions_pkey` | Primary Key | `id` | PASS | Auto-incrementing 64-bit integer (`BIGSERIAL`). |
| `review_suggestions_review_code_key` | Unique Constraint | `review_code` | PASS | Guarantees uniqueness of codes like `BN-REV-001`. |
| `idx_review_suggestions_is_used` | B-Tree Index | `is_used` | PASS | Fast filtering for available reviews. |
| `idx_review_suggestions_category` | B-Tree Index | `category` | PASS | Optimizes category filtering queries. |
| `idx_review_suggestions_review_code` | B-Tree Index | `review_code` | PASS | Optimizes atomic lookup during `/use`. |
| `idx_review_suggestions_avail_cat` | Composite Index | `(is_used, category, serial_number)` | PASS | Index covering composite category & order queries. |

---

## 3. Review Data Integrity (Excel vs Database Comparison)

An automated cell-by-cell comparison between `Buildnest_Genuine_Review_Suggestions_50.xlsx` (`Review Suggestions` sheet) and the database table was performed:

```text
Excel Rows Checked: 50
Database Rows Checked: 50
Serial Number Mismatches: 0
Category Mismatches: 0
Writing Style Mismatches: 0
Review Text Mismatches: 0
Word Count Mismatches: 0
Review Code Mismatches: 0
Fidelity Score: 100.0%
```

### Special Character & Unicode Preservation

All special characters were audited:
- Single typographic quote (e.g., in `BN-REV-003`: `I’m glad I connected with Buildnest...`) preserved in UTF-8 (Unicode U+2019).
- Ampersands (`&`) in categories (e.g., `Architecture & planning`, `Home & bungalow design`, `Construction & execution`, `Communication & support`) preserved with zero HTML entity corruption.
- Word counts in the database exactly reflect the word count calculations from the master workbook.

---

## 4. Usage State & Concurrency Audit

### Usage Logic Validation

A review is available if and only if `is_used = FALSE`.

The atomic conditional query used in `src/services/review.service.js` (lines 78–86):
```sql
UPDATE review_suggestions
SET 
  is_used = TRUE,
  used_at = NOW()
WHERE review_code = $1
  AND is_used = FALSE
RETURNING review_code, serial_number, category;
```

**Audit Verdict**:
1. When `rowCount === 1`, PostgreSQL atomically transitions the row from `is_used = FALSE` to `is_used = TRUE` and sets `used_at = NOW()`.
2. Any concurrent or subsequent execution targeting the same `review_code` evaluates `is_used = FALSE` to false, resulting in `rowCount === 0`.
3. No table locks or complex transaction isolation levels are required because PostgreSQL row-level locks on the updated row prevent race conditions.

---

## 5. SQL Safety & Parameterization

Every SQL query across the application was audited for SQL injection vulnerability:

| File | Line | Query Type | Parameterization | SQLi Risk |
| :--- | :--- | :--- | :--- | :--- |
| `src/server.js` | 47 | `SELECT 1 AS ok;` | Static string | NONE |
| `src/services/review.service.js` | 16–35 | `SELECT ... WHERE is_used = FALSE AND LOWER(category) = LOWER($1)` | Parameterized (`$1`) | NONE |
| `src/services/review.service.js` | 45–54 | `SELECT category, COUNT(*) ... GROUP BY category` | Static query | NONE |
| `src/services/review.service.js` | 78–86 | `UPDATE ... WHERE review_code = $1 AND is_used = FALSE` | Parameterized (`$1`) | NONE |
| `src/services/review.service.js` | 103 | `SELECT is_used, used_at FROM review_suggestions WHERE review_code = $1` | Parameterized (`$1`) | NONE |

**Conclusion**: Zero SQL string concatenation exists in the application query paths. All user-supplied input is safely passed via positional parameters (`$1`).

---

## 6. Identified Database Findings & Recommendations

### Finding DB-001: Absence of State Consistency CHECK Constraint
- **Severity**: LOW
- **Affected File**: `database/schema.sql`
- **Technical Explanation**: The schema does not enforce a database-level invariant linking `is_used` and `used_at`. While application logic sets both together, direct database manipulation could theoretically allow `is_used = TRUE` with `used_at IS NULL` or vice versa.
- **Recommended Correction**: Add a table CHECK constraint:
  ```sql
  ALTER TABLE review_suggestions 
  ADD CONSTRAINT chk_review_usage_state 
  CHECK ((is_used = FALSE AND used_at IS NULL) OR (is_used = TRUE AND used_at IS NOT NULL));
  ```

---

### Finding DB-002: Missing Explicit Transaction in Multi-Row Import Script
- **Severity**: MEDIUM
- **Affected File**: `scripts/import-reviews.js` (lines 80–126)
- **Technical Explanation**: `import-reviews.js` iterates over the 50 workbook rows with individual `INSERT ... ON CONFLICT DO UPDATE` queries. It does not wrap the loop in `BEGIN` and `COMMIT` blocks. If an unhandled failure or termination occurs midway through execution, previously inserted rows remain committed, leaving a partial state.
- **Reproduction Steps**:
  1. Introduce a deliberate synthetic error at row 26 in `import-reviews.js`.
  2. Run `node scripts/import-reviews.js` against an empty table.
  3. Inspect database: Exactly 25 rows exist instead of a clean rollback.
- **Recommended Correction**: Wrap the loop with `await client.query('BEGIN')` and `await client.query('COMMIT')`, with `await client.query('ROLLBACK')` in the `catch` block.
