/**
 * Process entry point.
 *
 * Opens the database, starts the HTTP server, and shuts both down cleanly. Everything
 * the application actually does is assembled in app.js.
 */

import { createApp } from './app.js';
import { config } from './config/env.js';
import { initialiseDatabase, closeDatabase } from './db/database.js';

try {
  await initialiseDatabase();
} catch (err) {
  console.error('[startup] Database unavailable:', err.message);
  console.error('[startup] Check DATABASE_URL and that PostgreSQL is running.');
  process.exit(1);
}

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`SmartRecon API listening on http://localhost:${config.port} [${config.nodeEnv}]`);
});

/** Close the port and the pool so nothing is left holding either. */
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.log(`\n${signal} received — shutting down.`);
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  });
}
