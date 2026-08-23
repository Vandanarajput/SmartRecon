/**
 * Error handling.
 *
 * Two pieces, both mounted last in app.js:
 *   notFound     — anything that matched no route
 *   errorHandler — anything a route threw
 *
 * Errors carrying a statusCode (see utils/validation.js) are treated as the client's
 * fault and their message is returned. Anything else is treated as our fault: it is
 * logged in full, and the client is told only that something went wrong, so that internal
 * details such as file paths or SQL are never leaked in a response.
 */

import { config } from '../config/env.js';

/** Reached when no route matched. */
export function notFound(req, res) {
  res.status(404).json({
    error: `No route matches ${req.method} ${req.originalUrl}`,
  });
}

/** Express recognises an error handler by its four parameters; `next` must stay. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode ?? 500;

  if (statusCode >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    return res.status(statusCode).json({
      error: 'Internal server error.',
      // The stack is useful while developing and must never reach production.
      ...(config.isProduction ? {} : { detail: err.message, stack: err.stack }),
    });
  }

  return res.status(statusCode).json({ error: err.message });
}
