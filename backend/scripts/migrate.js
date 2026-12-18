require('dotenv').config();
const fs = require('fs');
const path = require('path');
if (!process.env.DATABASE_URL) {
  console.error('Database migration failed: DATABASE_URL must be configured before running migrations');
  process.exit(1);
}
const pool = require('../config/db');

async function run() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL must be configured before running migrations');
  }

  const schema = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  const seed = fs.readFileSync(path.join(__dirname, '..', 'db', 'seed.sql'), 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(schema);
    await client.query(seed);
    await client.query('COMMIT');
    console.log('Database schema and seed applied successfully.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((error) => {
  console.error('Database migration failed:', error.message);
  process.exitCode = 1;
});
