/**
 * Express application.
 *
 * Deliberately separate from server.js: this module builds the app but never opens a
 * port, so tests can import and exercise it without occupying one.
 *
 * Mounting order matters. Routes are registered first; the not-found and error handlers
 * must come last, because Express walks this stack in order.
 *
 * There is no CORS middleware, and none is needed: the frontend's dev server proxies
 * /api to this process, so the browser only ever makes same-origin requests.
 */

import express from 'express';
import healthRoutes from './routes/health.routes.js';
import accountRoutes from './routes/account.routes.js';
import guarantyFileRoutes from './routes/guarantyFile.routes.js';
import reconciliationRoutes from './routes/reconciliation.routes.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const API_PREFIX = '/api/v1';

export function createApp() {
  const app = express();

  app.use(express.json({ limit: '1mb' }));

  // Health sits at the root, where uptime monitors conventionally expect it.
  app.use(healthRoutes);

  app.use(API_PREFIX, accountRoutes);
  app.use(API_PREFIX, guarantyFileRoutes);
  app.use(API_PREFIX, reconciliationRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
