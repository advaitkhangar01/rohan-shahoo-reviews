/**
 * Buildnest Review Application — Comprehensive Audit Test Suite
 * Tests all requirements across Database, API, Concurrency, Security,
 * Error Handling, and Pool Exhaustion against the isolated test database: buildnest_test_audit.
 */

const http = require('http');
const { Pool } = require('pg');

process.env.DATABASE_URL = 'postgresql://postgres@localhost:5432/buildnest_test_audit';
process.env.NODE_ENV = 'test';
process.env.PORT = '3088';

const app = require('../src/server');
const testDb = new Pool({
  connectionString: 'postgresql://postgres@localhost:5432/buildnest_test_audit'
});

const TEST_PORT = 3088;
let serverInstance = null;

function request(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    let payload = null;
    const reqHeaders = { ...headers };

    if (body !== null) {
      if (typeof body === 'string') {
        payload = body;
      } else {
        payload = JSON.stringify(body);
        if (!reqHeaders['Content-Type']) {
          reqHeaders['Content-Type'] = 'application/json';
        }
      }
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path,
      method,
      headers: reqHeaders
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

const auditResults = {
  total: 0,
  passed: 0,
  failed: 0,
  details: []
};

function recordTest(category, name, passed, notes = '') {
  auditResults.total++;
  if (passed) {
    auditResults.passed++;
    console.log(`  [PASS] ${category}: ${name}`);
  } else {
    auditResults.failed++;
    console.error(`  [FAIL] ${category}: ${name} -- ${notes}`);
  }
  auditResults.details.push({ category, name, passed, notes });
}

async function runAuditSuite() {
  console.log('================================================================');
  console.log('  BUILDNEST REVIEW APPLICATION — COMPREHENSIVE AUDIT TEST SUITE');
  console.log('  Target Database: buildnest_test_audit (Isolated)');
  console.log('================================================================\n');

  serverInstance = app.listen(TEST_PORT, '127.0.0.1');
  await new Promise(r => setTimeout(r, 600));

  try {
    // ------------------------------------------------------------------------
    // SECTION 1: Healthcheck & Service Status
    // ------------------------------------------------------------------------
    console.log('--- 1. Healthcheck & Infrastructure Probes ---');
    const health = await request('GET', '/health');
    recordTest('Health', 'Healthcheck responds HTTP 200', health.status === 200);
    recordTest('Health', 'Database status reports connected', health.body && health.body.database === 'connected');
    recordTest('Health', 'Healthcheck timestamp is valid ISO string', health.body && !isNaN(Date.parse(health.body.timestamp)));

    // ------------------------------------------------------------------------
    // SECTION 2: Reset Test DB to 50 Fresh Unused Records
    // ------------------------------------------------------------------------
    await testDb.query('UPDATE review_suggestions SET is_used = FALSE, used_at = NULL;');

    // ------------------------------------------------------------------------
    // SECTION 3: API Endpoint Tests
    // ------------------------------------------------------------------------
    console.log('\n--- 2. API Endpoints & Contract Verification ---');

    // Test 2.1: GET /api/reviews
    const allReviews = await request('GET', '/api/reviews');
    recordTest('API', 'GET /api/reviews returns HTTP 200', allReviews.status === 200);
    recordTest('API', 'GET /api/reviews count equals 50', allReviews.body && allReviews.body.count === 50);
    recordTest('API', 'Reviews have required fields (reviewCode, category, writingStyle, reviewText, wordCount)', 
      allReviews.body && allReviews.body.reviews.every(r => r.reviewCode && r.category && r.reviewText && r.wordCount > 0));

    // Test 2.2: GET /api/reviews/categories
    const cats = await request('GET', '/api/reviews/categories');
    recordTest('API', 'GET /api/reviews/categories returns HTTP 200', cats.status === 200);
    recordTest('API', 'Categories count equals 7', cats.body && Array.isArray(cats.body.categories) && cats.body.categories.length === 7);

    // Test 2.3: Check if GET /api/categories is routed (Finding API-001)
    const directCats = await request('GET', '/api/categories');
    const directCatsIsJson = directCats.headers['content-type']?.includes('application/json');
    recordTest('API', 'GET /api/categories returns HTTP 200 with JSON categories (API-001)', 
      directCats.status === 200 && directCatsIsJson && Array.isArray(directCats.body?.categories) && directCats.body.categories.length === 7, 
      `Actual status: ${directCats.status}, Content-Type: ${directCats.headers['content-type']}`
    );

    // Test 2.3b: Check API 404 Guard for undefined GET /api/* (Finding API-002)
    const undefGet = await request('GET', '/api/nonexistent-endpoint');
    const undefGetIsJson = undefGet.headers['content-type']?.includes('application/json');
    recordTest('API', 'Undefined GET /api/* returns HTTP 404 JSON (API-002)',
      undefGet.status === 404 && undefGetIsJson && undefGet.body?.success === false,
      `Status: ${undefGet.status}, Content-Type: ${undefGet.headers['content-type']}`
    );

    // Test 2.3c: Check API 404 Guard for undefined POST /api/* (Finding API-002)
    const undefPost = await request('POST', '/api/nonexistent-endpoint', { test: true });
    recordTest('API', 'Undefined POST /api/* returns HTTP 404 JSON (API-002)',
      undefPost.status === 404 && undefPost.body?.success === false
    );

    // Test 2.4: GET /api/reviews?category=Architecture%20%26%20planning
    const archReviews = await request('GET', '/api/reviews?category=Architecture%20%26%20planning');
    recordTest('API', 'Category query filtering works accurately', 
      archReviews.status === 200 && archReviews.body.count === 10 && archReviews.body.reviews.every(r => r.category.toLowerCase().includes('architecture')));

    // Test 2.5: GET /api/reviews?category=NonExistentCategory
    const emptyCat = await request('GET', '/api/reviews?category=NonExistentCategory');
    recordTest('API', 'Non-existent category returns empty list (count 0)', 
      emptyCat.status === 200 && emptyCat.body.count === 0 && emptyCat.body.reviews.length === 0);

    // ------------------------------------------------------------------------
    // SECTION 4: Input Validation & Boundary Testing
    // ------------------------------------------------------------------------
    console.log('\n--- 3. Input Validation & Edge Case Handling ---');

    // Test 3.1: Empty POST body
    const emptyPost = await request('POST', '/api/reviews/BN-REV-001/use', {});
    recordTest('Validation', 'Empty body rejected with HTTP 400', emptyPost.status === 400);

    // Test 3.2: copied: false
    const falseFlag = await request('POST', '/api/reviews/BN-REV-001/use', { copied: false });
    recordTest('Validation', '{ copied: false } rejected with HTTP 400', falseFlag.status === 400);

    // Test 3.3: copied as string "true"
    const stringFlag = await request('POST', '/api/reviews/BN-REV-001/use', { copied: 'true' });
    recordTest('Validation', '{ copied: "true" } (string) rejected with HTTP 400', stringFlag.status === 400);

    // Test 3.4: copied as number 1
    const numberFlag = await request('POST', '/api/reviews/BN-REV-001/use', { copied: 1 });
    recordTest('Validation', '{ copied: 1 } (number) rejected with HTTP 400', numberFlag.status === 400);

    // Test 3.5: Malformed JSON body
    const malformedJson = await request('POST', '/api/reviews/BN-REV-001/use', '{ "copied": ', { 'Content-Type': 'application/json' });
    recordTest('Validation', 'Malformed JSON returns HTTP 400 without crashing server', malformedJson.status === 400);

    // Test 3.6: Non-existent reviewCode
    const nonExistentCode = await request('POST', '/api/reviews/BN-REV-999-NOTFOUND/use', { copied: true });
    recordTest('Validation', 'Non-existent review code returns HTTP 404', nonExistentCode.status === 404);

    // Test 3.7: Overly long reviewCode (> 30 characters)
    const longCode = await request('POST', '/api/reviews/BN-REV-OVERLY-LONG-CODE-THAT-EXCEEDS-THIRTY-CHARS/use', { copied: true });
    recordTest('Validation', 'Review code exceeding length limit returns HTTP 400', longCode.status === 400);

    // Test 3.8: SQL Injection probe in reviewCode
    const sqliCode = await request('POST', encodeURI("/api/reviews/' OR '1'='1/use"), { copied: true });
    recordTest('Security', "SQL injection probe (' OR '1'='1) handled safely without 500 error", 
      sqliCode.status === 404 || sqliCode.status === 400);

    // ------------------------------------------------------------------------
    // SECTION 5: Usage State & Atomic Consumption
    // ------------------------------------------------------------------------
    console.log('\n--- 4. Usage State & Atomic Consumption ---');

    // Test 4.1: First valid consumption
    const useFirst = await request('POST', '/api/reviews/BN-REV-001/use', { copied: true });
    recordTest('State', 'First copy of BN-REV-001 succeeds with HTTP 200', useFirst.status === 200 && useFirst.body.success === true);

    // Test 4.2: Verify PostgreSQL state for BN-REV-001
    const dbRow = await testDb.query('SELECT is_used, used_at FROM review_suggestions WHERE review_code = $1;', ['BN-REV-001']);
    const isUsedDb = dbRow.rows[0].is_used === true && dbRow.rows[0].used_at !== null;
    recordTest('State', 'PostgreSQL confirms is_used=true and used_at is populated', isUsedDb);

    // Test 4.3: Subsequent consumption of same code must return 409 Conflict
    const useSecond = await request('POST', '/api/reviews/BN-REV-001/use', { copied: true });
    recordTest('State', 'Subsequent copy of BN-REV-001 returns HTTP 409 Conflict', useSecond.status === 409 && useSecond.body.success === false);

    // Test 4.4: Verify consumed review is no longer in GET /api/reviews
    const reviewsAfterUse = await request('GET', '/api/reviews');
    const foundUsed = reviewsAfterUse.body.reviews.find(r => r.reviewCode === 'BN-REV-001');
    recordTest('State', 'Consumed review is excluded from GET /api/reviews list', !foundUsed && reviewsAfterUse.body.count === 49);

    // ------------------------------------------------------------------------
    // SECTION 6: Concurrency Auditing (Scenarios A, B, C, D)
    // ------------------------------------------------------------------------
    console.log('\n--- 5. Concurrency Auditing ---');

    // Scenario A: 10 simultaneous requests for the same suggestion (BN-REV-002)
    const concurrentA = Array.from({ length: 10 }).map(() =>
      request('POST', '/api/reviews/BN-REV-002/use', { copied: true })
    );
    const resultsA = await Promise.all(concurrentA);
    const successA = resultsA.filter(r => r.status === 200).length;
    const conflictA = resultsA.filter(r => r.status === 409).length;

    recordTest('Concurrency', 'Scenario A: Exactly 1 of 10 simultaneous requests succeeds (HTTP 200)', successA === 1, `Got ${successA} successes`);
    recordTest('Concurrency', 'Scenario A: Remaining 9 requests receive HTTP 409 Conflict', conflictA === 9, `Got ${conflictA} conflicts`);

    // Verify DB count of consumed records for BN-REV-002
    const dbCountA = await testDb.query('SELECT COUNT(*) FROM review_suggestions WHERE review_code = $1 AND is_used = TRUE;', ['BN-REV-002']);
    recordTest('Concurrency', 'Scenario A: Exactly 1 record marked as used in PostgreSQL', parseInt(dbCountA.rows[0].count, 10) === 1);

    // Scenario B: 5 simultaneous requests for DIFFERENT suggestions (BN-REV-003 to BN-REV-007)
    const targetsB = ['BN-REV-003', 'BN-REV-004', 'BN-REV-005', 'BN-REV-006', 'BN-REV-007'];
    const concurrentB = targetsB.map(code =>
      request('POST', `/api/reviews/${code}/use`, { copied: true })
    );
    const resultsB = await Promise.all(concurrentB);
    const successB = resultsB.filter(r => r.status === 200).length;
    recordTest('Concurrency', 'Scenario B: Simultaneous consumption of 5 different suggestions all succeed independently', successB === 5, `Got ${successB} successes`);

    // Scenario C: Customer A reads suggestions, Customer B consumes, Customer A attempts consumption
    // 1. Fetch available reviews
    const listBeforeC = await request('GET', '/api/reviews');
    const targetC = listBeforeC.body.reviews[0].reviewCode;
    // 2. Customer B consumes targetC
    const consumeB = await request('POST', `/api/reviews/${targetC}/use`, { copied: true });
    // 3. Customer A attempts to consume targetC
    const consumeA = await request('POST', `/api/reviews/${targetC}/use`, { copied: true });
    recordTest('Concurrency', 'Scenario C: Late consumption attempt receives 409 Conflict', 
      consumeB.status === 200 && consumeA.status === 409);

    // ------------------------------------------------------------------------
    // SECTION 7: Pool Exhaustion (Section 10)
    // ------------------------------------------------------------------------
    console.log('\n--- 6. Review Pool Exhaustion & Empty States ---');

    // Mark 49 suggestions as used, leave 1
    await testDb.query("UPDATE review_suggestions SET is_used = TRUE, used_at = NOW() WHERE review_code != 'BN-REV-050';");
    await testDb.query("UPDATE review_suggestions SET is_used = FALSE, used_at = NULL WHERE review_code = 'BN-REV-050';");

    const singleRemaining = await request('GET', '/api/reviews');
    recordTest('Exhaustion', 'Single remaining suggestion returns count 1', 
      singleRemaining.status === 200 && singleRemaining.body.count === 1 && singleRemaining.body.reviews[0].reviewCode === 'BN-REV-050');

    // Consume the final suggestion
    const consumeFinal = await request('POST', '/api/reviews/BN-REV-050/use', { copied: true });
    recordTest('Exhaustion', 'Final remaining suggestion consumed successfully', consumeFinal.status === 200);

    // Test fully exhausted pool
    const emptyPool = await request('GET', '/api/reviews');
    recordTest('Exhaustion', 'Fully exhausted pool returns count 0 with HTTP 200', 
      emptyPool.status === 200 && emptyPool.body.count === 0 && emptyPool.body.reviews.length === 0);

    // Categories in exhausted pool
    const catsExhausted = await request('GET', '/api/reviews/categories');
    const allZero = catsExhausted.body.categories.every(c => c.availableCount === 0);
    recordTest('Exhaustion', 'Categories report availableCount=0 when pool exhausted', allZero);

    // ------------------------------------------------------------------------
    // SECTION 8: Security & HTTP Headers
    // ------------------------------------------------------------------------
    console.log('\n--- 7. Security Headers & Defense Verification ---');

    const homeResp = await request('GET', '/');
    recordTest('Security', 'X-Content-Type-Options: nosniff present', homeResp.headers['x-content-type-options'] === 'nosniff');
    recordTest('Security', 'X-Frame-Options: SAMEORIGIN present', homeResp.headers['x-frame-options'] === 'SAMEORIGIN');
    recordTest('Security', 'Referrer-Policy present', !!homeResp.headers['referrer-policy']);
    const csp = homeResp.headers['content-security-policy'] || '';
    const cspValid = csp.includes("default-src 'self'") && csp.includes("fonts.gstatic.com") && csp.includes("fonts.googleapis.com");
    recordTest('Security', 'Content-Security-Policy header configured with strict font/script origins (SEC-003)', cspValid, `CSP: ${csp}`);
    // Test payload > 10kb
    const largePayload = { copied: true, junk: 'A'.repeat(15 * 1024) };
    const largeResp = await request('POST', '/api/reviews/BN-REV-001/use', largePayload);
    recordTest('Security', 'Payload size limit: Request > 10kb rejected with HTTP 413', largeResp.status === 413, `Got ${largeResp.status}`);

    // Restore DB records
    await testDb.query('UPDATE review_suggestions SET is_used = FALSE, used_at = NULL;');

  } catch (err) {
    console.error('Test suite runtime error:', err);
  } finally {
    if (serverInstance) serverInstance.close();
    await testDb.end();
  }

  console.log('\n================================================================');
  console.log(`  AUDIT SUITE SUMMARY: ${auditResults.passed} Passed, ${auditResults.failed} Failed out of ${auditResults.total} Tests`);
  console.log('================================================================\n');

  return auditResults;
}

runAuditSuite().then(results => {
  if (results.failed > 0) {
    console.log('Tests finished with some failures (findings captured for report).');
  }
});
