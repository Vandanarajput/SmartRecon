/**
 * Database connection.
 *
 * Every SQL statement in the project lives in this folder. Nothing outside db/ knows
 * which engine is in use or sees a row, a column name or a query.
 *
 * The pool is created lazily so that importing this module never opens a socket —
 * tests and tooling can import the app without a database being present.
 */

import pg from 'pg';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config/env.js';

const here = dirname(fileURLToPath(import.meta.url));

// Postgres returns BIGINT as a string to avoid precision loss. Every BIGINT in this
// schema is a cents amount well inside Number.MAX_SAFE_INTEGER, so parsing to a number
// is safe and saves converting at every call site.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number(value));

// A DATE is a calendar date: no time, no zone. node-postgres would otherwise build a JS
// Date at *local* midnight, and any later toISOString() shifts it into UTC — moving the
// date back a day for anyone east of Greenwich. A statement dated the 31st must stay the
// 31st in Karachi and in Chicago alike, so DATE is kept as the string Postgres sent.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

let pool;

/** The connection pool, created on first use. */
export function getPool() {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: config.databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });

    // An idle client erroring must not take the process down.
    pool.on('error', (err) => console.error('[db] idle client error:', err.message));
  }
  return pool;
}

/** Run a parameterised query. The only way the rest of the app reaches the database. */
export function query(text, params) {
  return getPool().query(text, params);
}

/**
 * Apply the schema. Every statement uses IF NOT EXISTS or ON CONFLICT, so this is safe
 * to run on every startup and needs no migration tracking yet.
 */
export async function initialiseDatabase() {
  const schema = readFileSync(join(here, 'schema.sql'), 'utf-8');
  await query(schema);
}

/** Close the pool. Used on shutdown. */
export async function closeDatabase() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
