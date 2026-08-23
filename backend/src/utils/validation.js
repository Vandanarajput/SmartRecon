/**
 * Request validation helpers.
 *
 * These produce errors carrying an HTTP status code, so the error handler can turn a
 * validation failure into a 400 without every controller writing the same try/catch.
 */

/** An error the client caused, and can fix by changing the request. */
export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = 400;
  }
}

/** Throw unless every named field is present and non-empty. */
export function requireFields(body, fields) {
  const missing = fields.filter((field) => {
    const value = body?.[field];
    return value === undefined || value === null || value === '';
  });

  if (missing.length > 0) {
    throw new ValidationError(`Missing required field(s): ${missing.join(', ')}.`);
  }
}

/** Throw unless the value is an ISO calendar date, YYYY-MM-DD, that actually exists. */
export function requireIsoDate(value, label) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    throw new ValidationError(`${label} must be a date in YYYY-MM-DD format.`);
  }

  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(value)) {
    throw new ValidationError(`${label} is not a real calendar date.`);
  }
}
