/**
 * Buildnest Nagpur — Excel Import Script
 * Reads Buildnest_Genuine_Review_Suggestions_50.xlsx ("Review Suggestions" sheet)
 * and imports all 50 review suggestions into the PostgreSQL database.
 * 
 * Rules:
 * 1. Read 'Review Suggestions' worksheet.
 * 2. Import all 50 records.
 * 3. Preserve review IDs (review_code).
 * 4. Preserve exact review text, categories, writing styles.
 * 5. Validate record count.
 * 6. Report missing or duplicate IDs.
 * 7. Do NOT overwrite is_used or used_at if records already exist.
 */

const fs = require('fs');
const path = require('path');
const xlsx = require('xlsx');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/buildnest',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
});

async function importReviews() {
  const excelFile = path.resolve(__dirname, '..', 'Buildnest_Genuine_Review_Suggestions_50.xlsx');

  if (!fs.existsSync(excelFile)) {
    console.error(`[Error] Workbook not found at: ${excelFile}`);
    process.exit(1);
  }

  console.log(`[Buildnest Import] Reading Excel workbook: ${excelFile}`);
  const workbook = xlsx.readFile(excelFile);

  const sheetName = 'Review Suggestions';
  if (!workbook.SheetNames.includes(sheetName)) {
    console.error(`[Error] Sheet "${sheetName}" not found in workbook. Available sheets:`, workbook.SheetNames);
    process.exit(1);
  }

  const sheet = workbook.Sheets[sheetName];
  const rawRows = xlsx.utils.sheet_to_json(sheet, { header: 1 });

  // Header is row 0: [Serial Number, Category, Writing Style, Review Text, Word Count, Review ID, Usage Guidance]
  const dataRows = rawRows.slice(1).filter(r => r && r[0] != null && r[0] !== '');

  console.log(`[Buildnest Import] Found ${dataRows.length} rows in "${sheetName}".`);

  if (dataRows.length !== 50) {
    console.warn(`[Warning] Expected exactly 50 rows, but found ${dataRows.length}.`);
  }

  const seenCodes = new Set();
  const duplicateCodes = [];
  const processedRecords = [];

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const [sn, category, writingStyle, reviewText, wordCount, reviewCode, usageGuidance] = row;

    const code = reviewCode ? String(reviewCode).trim() : '';
    if (!code) {
      console.error(`[Error] Row ${i + 2} has missing review ID / reviewCode.`);
      continue;
    }

    if (seenCodes.has(code)) {
      duplicateCodes.push(code);
    } else {
      seenCodes.add(code);
    }

    const text = reviewText ? String(reviewText).trim() : '';
    const cat = category ? String(category).trim() : 'General';
    const style = writingStyle ? String(writingStyle).trim() : 'General';
    const wc = wordCount != null ? parseInt(wordCount, 10) : text.split(/\s+/).length;
    const serial = sn != null ? parseInt(sn, 10) : i + 1;

    processedRecords.push({
      reviewCode: code,
      serialNumber: serial,
      category: cat,
      writingStyle: style,
      reviewText: text,
      wordCount: wc
    });
  }

  if (duplicateCodes.length > 0) {
    console.error('[Error] Duplicate review codes found in workbook:', duplicateCodes);
    process.exit(1);
  }

  console.log(`[Buildnest Import] Successfully parsed ${processedRecords.length} unique records.`);

  const client = await pool.connect();
  try {
    console.log('[Buildnest Import] Connecting to PostgreSQL database...');

    // Ensure schema exists
    const schemaSql = fs.readFileSync(path.resolve(__dirname, '..', 'database', 'schema.sql'), 'utf-8');
    await client.query(schemaSql);

    // Begin explicit transaction (Finding DB-002)
    await client.query('BEGIN');

    let insertedCount = 0;
    let updatedCount = 0;

    for (const record of processedRecords) {
      // Upsert: If record already exists, update text/category/style if changed,
      // but PRESERVE is_used and used_at!
      const query = `
        INSERT INTO review_suggestions (
          review_code,
          serial_number,
          category,
          writing_style,
          review_text,
          word_count,
          is_used
        )
        VALUES ($1, $2, $3, $4, $5, $6, FALSE)
        ON CONFLICT (review_code) DO UPDATE
        SET
          serial_number = EXCLUDED.serial_number,
          category = EXCLUDED.category,
          writing_style = EXCLUDED.writing_style,
          review_text = EXCLUDED.review_text,
          word_count = EXCLUDED.word_count
          -- is_used and used_at are intentionally untouched to preserve customer usage status!
        RETURNING (xmax = 0) AS is_inserted;
      `;

      const res = await client.query(query, [
        record.reviewCode,
        record.serialNumber,
        record.category,
        record.writingStyle,
        record.reviewText,
        record.wordCount
      ]);

      if (res.rows[0].is_inserted) {
        insertedCount++;
      } else {
        updatedCount++;
      }
    }

    // Commit transaction only if all 50 records processed successfully
    await client.query('COMMIT');

    console.log(`[Buildnest Import] Import finished successfully:`);
    console.log(`  - Newly inserted: ${insertedCount}`);
    console.log(`  - Updated / Existing preserved: ${updatedCount}`);
    console.log(`  - Total records processed: ${processedRecords.length}`);

    // Verify database counts
    const countRes = await client.query('SELECT COUNT(*) AS total, COUNT(DISTINCT category) AS cat_count, COUNT(*) FILTER (WHERE is_used = FALSE) AS available_count FROM review_suggestions;');
    console.log(`[Buildnest Import] Database verification:`);
    console.log(`  - Total rows in DB: ${countRes.rows[0].total}`);
    console.log(`  - Categories: ${countRes.rows[0].cat_count}`);
    console.log(`  - Available suggestions: ${countRes.rows[0].available_count}`);

  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[Buildnest Import] Database error (Transaction rolled back):', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

importReviews();
