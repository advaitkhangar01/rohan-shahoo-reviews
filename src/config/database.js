/**
 * PostgreSQL Database Connection Pool
 * Uses node-postgres (pg) connection pooling with parameterized queries.
 */

const { Pool } = require('pg');
require('dotenv').config();

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/buildnest';
const isSsl = process.env.DB_SSL === 'true';

const pool = new Pool({
  connectionString,
  ssl: isSsl ? { rejectUnauthorized: false } : false,
  max: parseInt(process.env.DB_POOL_MAX || '15', 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

pool.on('error', (err) => {
  console.error('[Database Pool Error]', err);
});

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params)
};
