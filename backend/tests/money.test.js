import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { toCents, toDollars, formatUSD } from '../src/utils/money.js';

describe('money', () => {
  test('converts dollars to whole cents', () => {
    assert.equal(toCents(1425800.5), 142580050);
    assert.equal(toCents('1425800.50'), 142580050);
    assert.equal(toCents(0), 0);
    assert.equal(toCents(-25000), -2500000);
  });

  test('treats empty input as zero', () => {
    assert.equal(toCents(null), 0);
    assert.equal(toCents(undefined), 0);
    assert.equal(toCents(''), 0);
  });

  test('rejects non-numeric input', () => {
    assert.throws(() => toCents('abc', 'trialBalance'), /trialBalance must be a number/);
  });

  test('rejects more than two decimal places', () => {
    assert.throws(() => toCents('10.005', 'trialBalance'), /at most 2 decimal places/);
  });

  test('round-trips back to dollars', () => {
    assert.equal(toDollars(142580050), 1425800.5);
  });

  test('formats as US currency', () => {
    assert.equal(formatUSD(142580050), '$1,425,800.50');
  });

  test('repeated cent additions do not drift', () => {
    // 0.1 + 0.2 !== 0.3 in floating point. In cents it is exact.
    let total = 0;
    for (let i = 0; i < 10; i += 1) total += toCents(0.1);
    assert.equal(total, 100);
    assert.equal(toDollars(total), 1);
  });
});
