/**
 * Money handling.
 *
 * All monetary arithmetic in this project is done in integer cents.
 *
 * Floating point cannot represent most decimal fractions exactly, so 0.1 + 0.2 does not
 * equal 0.3 in JavaScript. In a reconciliation that surfaces as a phantom one-cent
 * variance on figures that are actually in balance — which is worse than useless, because
 * it sends someone hunting for an error that does not exist.
 *
 * Inputs are therefore restricted to at most two decimal places, which makes the
 * conversion to cents exact.
 */

const MAX_DECIMAL_PLACES = 2;

/**
 * Convert a dollar amount to whole cents.
 * @param {number|string} value dollars, e.g. 1425800.5 or "1425800.50"
 * @param {string} [label] field name, used in error messages
 * @returns {number} whole cents, e.g. 142580050
 */
export function toCents(value, label = 'amount') {
  if (value === null || value === undefined || value === '') {
    return 0;
  }

  const raw = String(value).trim();
  const parsed = Number(raw);

  if (!Number.isFinite(parsed)) {
    throw new RangeError(`${label} must be a number, received "${raw}".`);
  }

  const decimals = raw.includes('.') ? raw.split('.')[1].length : 0;
  if (decimals > MAX_DECIMAL_PLACES) {
    throw new RangeError(
      `${label} may have at most ${MAX_DECIMAL_PLACES} decimal places, received "${raw}".`
    );
  }

  return Math.round(parsed * 100);
}

/**
 * Convert whole cents back to a dollar number.
 * @param {number} cents
 * @returns {number}
 */
export function toDollars(cents) {
  return cents / 100;
}

/**
 * Format whole cents as US currency for display.
 * @param {number} cents
 * @returns {string} e.g. "$1,425,800.50"
 */
export function formatUSD(cents) {
  return toDollars(cents).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
  });
}
