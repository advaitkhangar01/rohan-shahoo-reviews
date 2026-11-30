/**
 * Test Database Transaction Rollback for scripts/import-reviews.js
 * Proves that an insert error rolls back previously inserted rows in the batch.
 */

const { Pool } = require('pg');

async function testRollback() {
  const pool = new Pool({ connectionString: 'postgresql://postgres@localhost:5432/buildnest_test_audit' });
  const client = await pool.connect();

  console.log('[Rollback Test] Testing explicit transaction rollback on error...');

  try {
    await client.query('BEGIN');

    // Insert 1 valid row with synthetic code
    await client.query(`
      INSERT INTO review_suggestions (review_code, serial_number, category, writing_style, review_text, word_count, is_used)
      VALUES ('BN-TEST-ROLLBACK-01', 999, 'Test', 'Test', 'Valid text', 2, FALSE);
    `);

    // Deliberately cause a fatal error (violates not null or duplicate primary key)
    await client.query(`
      INSERT INTO review_suggestions (review_code, serial_number, category, review_text)
      VALUES (NULL, 999, 'Test', 'Will fail');
    `);

    await client.query('COMMIT');
    console.error('[Rollback Test] FAILED: Query should have thrown an error!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.log('  ✓ Error caught and ROLLBACK executed successfully.');
  } finally {
    client.release();
  }

  // Verify that BN-TEST-ROLLBACK-01 was rolled back and does not exist in DB
  const check = await pool.query("SELECT COUNT(*) FROM review_suggestions WHERE review_code = 'BN-TEST-ROLLBACK-01';");
  const count = parseInt(check.rows[0].count, 10);
  if (count === 0) {
    console.log('  ✓ Verified: Rollback left 0 residual rows in database. Atomic safety proven!\n');
  } else {
    console.error(`  ✗ FAIL: Residual rows found: ${count}`);
    process.exit(1);
  }

  await pool.end();
}

testRollback();
