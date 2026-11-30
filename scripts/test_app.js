/**
 * Buildnest Nagpur — Automated Test Suite
 * Tests server, static assets, database pool, API endpoints,
 * atomic updates, and concurrent usage handling.
 */

const http = require('http');
const app = require('../src/server');
const { pool } = require('../src/config/database');

const TEST_PORT = 3099;

function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {})
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (e) {
          json = data;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: json
        });
      });
    });

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  console.log('======================================================');
  console.log('  BUILDNEST NAGPUR — TEST SUITE');
  console.log('======================================================\n');

  const server = app.listen(TEST_PORT, '127.0.0.1');
  await new Promise(r => setTimeout(r, 600));

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✓ ${message}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${message}`);
      failed++;
    }
  }

  try {
    // Reset test reviews to unused for clean testing
    await pool.query('UPDATE review_suggestions SET is_used = FALSE, used_at = NULL WHERE review_code IN ($1, $2, $3);', [
      'BN-REV-048', 'BN-REV-049', 'BN-REV-050'
    ]);

    // 1. Healthcheck
    console.log('[Test 1] Healthcheck Endpoint');
    const health = await request('GET', '/health');
    assert(health.status === 200, `Healthcheck returned HTTP 200 (got ${health.status})`);
    assert(health.body.database === 'connected', `Database connection verified (${health.body.database})`);

    // 2. Static File Serving
    console.log('\n[Test 2] Static Asset Serving');
    const indexHtml = await request('GET', '/');
    assert(indexHtml.status === 200 && typeof indexHtml.body === 'string' && indexHtml.body.includes('Buildnest'), 'index.html served at root');

    const styleCss = await request('GET', '/css/style.css');
    assert(styleCss.status === 200 && typeof styleCss.body === 'string' && styleCss.body.includes('--primary'), 'css/style.css served');

    const appJs = await request('GET', '/js/app.js');
    assert(appJs.status === 200 && typeof appJs.body === 'string' && appJs.body.includes('Buildnest Nagpur'), 'js/app.js served');

    // 3. Categories API
    console.log('\n[Test 3] Categories API (/api/reviews/categories)');
    const cats = await request('GET', '/api/reviews/categories');
    assert(cats.status === 200, `Categories returned HTTP 200`);
    assert(Array.isArray(cats.body.categories) && cats.body.categories.length === 7, `7 categories returned (got ${cats.body.categories?.length})`);

    // 4. Reviews API
    console.log('\n[Test 4] Reviews API (/api/reviews)');
    const reviews = await request('GET', '/api/reviews');
    assert(reviews.status === 200, `Reviews returned HTTP 200`);
    assert(reviews.body.count > 0, `Returned ${reviews.body.count} available suggestions`);

    // 5. Category Filter
    console.log('\n[Test 5] Category Filtering');
    const filtered = await request('GET', '/api/reviews?category=Architecture%20%26%20planning');
    assert(filtered.status === 200, `Category filter returned HTTP 200`);
    assert(filtered.body.reviews.every(r => r.category.toLowerCase().includes('architecture')), 'All returned items match requested category');

    // 6. Validation on /use
    console.log('\n[Test 6] Request Validation on /use');
    const missingBody = await request('POST', '/api/reviews/BN-REV-050/use', {});
    assert(missingBody.status === 400, `Rejected missing copied flag with HTTP 400 (got ${missingBody.status})`);

    const falseFlag = await request('POST', '/api/reviews/BN-REV-050/use', { copied: false });
    assert(falseFlag.status === 400, `Rejected { copied: false } with HTTP 400`);

    // 7. Atomic Usage Consumption
    console.log('\n[Test 7] Atomic Usage Consumption');
    const useFirst = await request('POST', '/api/reviews/BN-REV-050/use', { copied: true });
    assert(useFirst.status === 200 && useFirst.body.success === true, `First consumption returned HTTP 200`);

    // Verify in DB
    const dbCheck = await pool.query('SELECT is_used, used_at FROM review_suggestions WHERE review_code = $1;', ['BN-REV-050']);
    assert(dbCheck.rows[0].is_used === true && dbCheck.rows[0].used_at !== null, 'PostgreSQL confirmed is_used = TRUE and used_at is set');

    // 8. Subsequent consumption must return 409 Conflict
    console.log('\n[Test 8] Subsequent Usage (Must Conflict)');
    const useSecond = await request('POST', '/api/reviews/BN-REV-050/use', { copied: true });
    assert(useSecond.status === 409 && useSecond.body.success === false, `Second consumption returned HTTP 409 Conflict`);

    // 9. Concurrency Test
    console.log('\n[Test 9] Concurrency Test (10 simultaneous requests for BN-REV-049)');
    const concurrentRequests = Array.from({ length: 10 }).map(() =>
      request('POST', '/api/reviews/BN-REV-049/use', { copied: true })
    );

    const results = await Promise.all(concurrentRequests);
    const successCount = results.filter(r => r.status === 200).length;
    const conflictCount = results.filter(r => r.status === 409).length;

    assert(successCount === 1, `Exactly 1 concurrent request succeeded (got ${successCount})`);
    assert(conflictCount === 9, `Remaining 9 concurrent requests received 409 Conflict (got ${conflictCount})`);

    // 10. Check that consumed items do not appear in available list
    console.log('\n[Test 10] Used Suggestions Hidden From Available List');
    const freshReviews = await request('GET', '/api/reviews');
    const foundUsed = freshReviews.body.reviews.find(r => r.reviewCode === 'BN-REV-050' || r.reviewCode === 'BN-REV-049');
    assert(!foundUsed, 'Consumed suggestions BN-REV-050 and BN-REV-049 are excluded from GET /api/reviews');

    // Clean up test records
    await pool.query('UPDATE review_suggestions SET is_used = FALSE, used_at = NULL WHERE review_code IN ($1, $2);', [
      'BN-REV-049', 'BN-REV-050'
    ]);
    console.log('\n[Cleanup] Test review records restored to unused.');

  } catch (err) {
    console.error('Fatal test error:', err);
    failed++;
  } finally {
    server.close();
    await pool.end();
  }

  console.log('\n======================================================');
  console.log(`  TEST RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log('======================================================\n');

  if (failed > 0) process.exit(1);
}

runTests();
