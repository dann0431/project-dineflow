const fs = require('fs');
const path = require('path');
const pool = require('./db');

const schemaSql = fs.readFileSync(
  path.join(__dirname, '..', 'db', 'startup-schema.sql'),
  'utf8'
);
const schemaLockKey = '741928364105';
let initializationPromise;

async function initializeSchema() {
  const client = await pool.connect();
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;
    await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [schemaLockKey]);
    await client.query(schemaSql);
    await client.query('COMMIT');
    transactionStarted = false;
    console.info('Startup database schema initialized successfully.');
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Startup schema rollback failed:', rollbackError);
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

function ensureSchema() {
  if (!initializationPromise) {
    initializationPromise = initializeSchema().catch((error) => {
      initializationPromise = undefined;
      throw error;
    });
  }
  return initializationPromise;
}

module.exports = ensureSchema;
