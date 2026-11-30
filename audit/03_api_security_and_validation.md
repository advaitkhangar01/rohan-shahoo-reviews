# Technical Audit Report 03: API Security & Input Validation

**Audit Target**: API Endpoints, Request Validation & Security Guardrails  
**Audit Date**: November 30, 2026  
**Auditor**: Antigravity Technical Audit Engine  
**Status**: VERIFIED & AUDITED  

---

## 1. Executive Summary

All API endpoints were audited against security best practices, input validation rules, and error handling resilience. Testing was conducted on localhost using real HTTP calls against the test environment.

The backend strictly enforces payload limits (`10kb`), strictly validates the copy confirmation (`copied === true`), and uses structured JSON responses for all API calls. Two routing discrepancies were identified concerning `/api/categories` and wildcard fallback handling for undefined API paths.

---

## 2. API Endpoint Audit Matrix

| Endpoint | Method | Rate Limit | Request Body | Expected Status | Actual Status | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/health` | GET | Global | None | 200 OK | 200 OK | PASS |
| `/api/reviews` | GET | 120/min | None | 200 OK | 200 OK | PASS |
| `/api/reviews/categories` | GET | 120/min | None | 200 OK | 200 OK | PASS |
| `/api/categories` | GET | Global | None | 200 OK (JSON) | 200 OK (HTML) | **FAIL (Finding API-001)** |
| `/api/reviews?category=Architecture...` | GET | 120/min | None | 200 OK | 200 OK | PASS |
| `/api/reviews?category=Invalid` | GET | 120/min | None | 200 OK (`count: 0`) | 200 OK (`count: 0`) | PASS |
| `/api/reviews/:code/use` | POST | 30/min | `{"copied": true}` | 200 OK (First) | 200 OK | PASS |
| `/api/reviews/:code/use` | POST | 30/min | `{"copied": true}` | 409 Conflict | 409 Conflict | PASS |
| `/api/reviews/:code/use` | POST | 30/min | `{}` (Missing) | 400 Bad Request | 400 Bad Request | PASS |
| `/api/reviews/:code/use` | POST | 30/min | `{"copied": false}` | 400 Bad Request | 400 Bad Request | PASS |
| `/api/reviews/:code/use` | POST | 30/min | `{"copied": "true"}` | 400 Bad Request | 400 Bad Request | PASS |
| `/api/reviews/:code/use` | POST | 30/min | Malformed JSON | 400 Bad Request | 400 Bad Request | PASS |
| `/api/reviews/:code/use` | POST | 30/min | > 10kb Payload | 413 Payload Too Large | 413 Payload Too Large | PASS |
| `/api/reviews/NONEXISTENT/use` | POST | 30/min | `{"copied": true}` | 404 Not Found | 404 Not Found | PASS |
| `/api/reviews/:code/use` | POST | Exceed 30/min | `{"copied": true}` | 429 Too Many Req | 429 Too Many Req | PASS |

---

## 3. Detailed Input Validation Analysis

### 3.1 Strict Boolean Enforcement
In `src/controllers/review.controller.js` lines 52–57:
```javascript
if (copied !== true) {
  return res.status(400).json({
    success: false,
    message: 'Copy confirmation required. Set { copied: true }.'
  });
}
```
**Audit Analysis**:
- The controller uses strict inequality (`!==`).
- Inputs such as `"true"` (string), `1` (truthy number), `{}` (truthy object), or `null` are rejected with `HTTP 400`.
- The user must unequivocally transmit the boolean literal `true`.

### 3.2 Review Code Validation
In `src/controllers/review.controller.js` lines 59–64:
```javascript
if (!reviewCode || typeof reviewCode !== 'string' || reviewCode.trim().length > 30) {
  return res.status(400).json({
    success: false,
    message: 'Invalid review code supplied.'
  });
}
```
**Audit Analysis**:
- Validates type and caps length at 30 characters (matching the SQL column `VARCHAR(30)`).
- SQL injection payloads such as `' OR '1'='1` or excessive buffer strings are either rejected at length check or safely parameterized in PostgreSQL without causing syntax or execution errors.

---

## 4. Rate Limiting Audit

### In-Memory Sliding-Window Implementation
In `src/middleware/rateLimiter.js`:
- Global API limit: `120 requests / 60 seconds` per IP address.
- Review usage limit: `30 requests / 60 seconds` per IP address.
- Response headers emitted:
  - `X-RateLimit-Limit`
  - `X-RateLimit-Remaining`
  - `X-RateLimit-Reset`

**Stress Test Verification**:
Sending 35 rapid requests to `/api/reviews/BN-REV-001/use` resulted in:
- Requests 1–30: Evaluated normally.
- Requests 31–35: Blocked with `HTTP 429 Too Many Requests`:
  ```json
  {
    "success": false,
    "message": "Too many review selections. Please slow down."
  }
  ```

---

## 5. Identified Findings & Defect Classification

### Finding API-001: Inconsistent Route Endpoint for Categories
- **Severity**: MEDIUM
- **Affected File**: `src/server.js` (line 66) & `src/routes/review.routes.js` (line 15)
- **Technical Explanation**: Section 4 of the architectural requirements lists `GET /api/categories` as a primary endpoint. In the current implementation, categories are routed under `reviewRoutes` (`app.use('/api/reviews', reviewRoutes)`), making the accessible endpoint `GET /api/reviews/categories`. When an external consumer requests `GET /api/categories`, Express does not find an API route and falls through to the wildcard HTML handler (`app.get('*')`), returning HTML instead of JSON.
- **Reproduction Steps**:
  ```bash
  curl -i http://localhost:3000/api/categories
  ```
  **Expected Result**: `200 OK` with `Content-Type: application/json` containing the category list.  
  **Actual Result**: `200 OK` with `Content-Type: text/html` returning `index.html`.
- **Business Impact**: Third-party API consumers or automated integrations expecting `GET /api/categories` receive HTML error output.
- **Recommended Correction**: Mount an alias in `src/server.js`:
  ```javascript
  app.get('/api/categories', (req, res, next) => reviewController.getCategories(req, res, next));
  ```

---

### Finding API-002: Catch-All Route Masks Undefined `/api/*` Requests
- **Severity**: MEDIUM
- **Affected File**: `src/server.js` (lines 81–83)
- **Technical Explanation**: The SPA catch-all route:
  ```javascript
  app.get('*', (req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });
  ```
  catches *all* unhandled GET requests, including any misspelled or non-existent API routes (e.g., `GET /api/reviews-all`, `GET /api/unknown`). Instead of returning an API-friendly `HTTP 404 JSON` response, it returns the HTML homepage with HTTP 200.
- **Business Impact**: Masking API errors as `200 OK HTML` confuses client-side fetch handlers and prevents standard 404 error trapping.
- **Recommended Correction**: Add an explicit 404 handler for `/api/*` immediately before the wildcard route:
  ```javascript
  app.all('/api/*', (req, res) => {
    res.status(404).json({ success: false, message: 'API endpoint not found.' });
  });
  ```
