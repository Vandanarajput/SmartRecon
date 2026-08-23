import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { reconcile, STATUS } from '../src/services/reconciliation.service.js';

/**
 * The worked example used throughout these tests.
 *
 * Opening files: Brown $60,000, Davis $40,000. Bank opens at $100,000.
 * During the month: Smith deposits $50,000 (posted), Jones deposits $30,000 (not yet
 * posted by the bank), Brown's $60,000 cheque is written but not yet cashed.
 *
 *   Trial balance  = 50,000 + 30,000 + 40,000            = 120,000
 *   Book balance   = 100,000 + 80,000 - 60,000           = 120,000
 *   Reconciled bank = 150,000 + 30,000 - 60,000          = 120,000
 */
const BALANCED_CASE = {
  trialBalance: 120000,
  bookBalance: 120000,
  bankStatementBalance: 150000,
  depositsInTransit: 30000,
  outstandingChecks: 60000,
};

describe('three-way reconciliation', () => {
  test('all three balances agreeing is BALANCED', () => {
    const r = reconcile(BALANCED_CASE);

    assert.equal(r.status, STATUS.BALANCED);
    assert.equal(r.balances.reconciledBankBalance, 120000);
    assert.equal(r.comparisons.trialVsBook.agree, true);
    assert.equal(r.comparisons.trialVsBank.agree, true);
    assert.equal(r.comparisons.bookVsBank.agree, true);
  });

  test('reconciled bank = statement + deposits in transit - outstanding cheques', () => {
    const r = reconcile({ ...BALANCED_CASE, bankStatementBalance: 200000 });
    assert.equal(r.balances.reconciledBankBalance, 200000 + 30000 - 60000);
  });

  test('an unrecorded bank fee shows as a shortage', () => {
    // The bank took a $500 wire fee nobody booked.
    const r = reconcile({ ...BALANCED_CASE, bankStatementBalance: 149500 });

    assert.equal(r.status, STATUS.BANK_VARIANCE);
    assert.equal(r.comparisons.trialVsBank.difference, 500);
    assert.equal(r.diagnosis.isShortage, true);
    assert.match(r.diagnosis.possibleCauses[0], /bank charged fees/i);
  });

  test('money that does not belong here shows as an excess, not a shortage', () => {
    const r = reconcile({ ...BALANCED_CASE, bankStatementBalance: 155000 });

    assert.equal(r.status, STATUS.BANK_VARIANCE);
    assert.equal(r.comparisons.trialVsBank.difference, -5000);
    assert.equal(r.diagnosis.isShortage, false);
    assert.match(r.diagnosis.possibleCauses[0], /operating funds/i);
  });

  /**
   * The case a two-way reconciliation cannot see.
   *
   * Jones's $30,000 was banked and entered in the receipts journal, but no file was ever
   * opened for it. The book balance includes it; the trial balance does not. The money is
   * all present, so trial-versus-bank alone would look wrong in a way that points at the
   * bank — while the real fault is entirely internal.
   */
  test('trial and book disagreeing is detected and reported as internal', () => {
    const r = reconcile({ ...BALANCED_CASE, trialBalance: 90000 });

    assert.equal(r.status, STATUS.INTERNAL_DISCREPANCY);
    assert.equal(r.comparisons.trialVsBook.difference, -30000);
    assert.equal(r.comparisons.trialVsBook.agree, false);
    assert.match(r.diagnosis.headline, /own records disagree/i);
  });

  test('an internal discrepancy takes priority over the bank comparison', () => {
    // Both comparisons are out. The internal fault must be reported first, because the
    // bank comparison is not meaningful until the agency's own records agree.
    const r = reconcile({
      ...BALANCED_CASE,
      trialBalance: 90000,
      bankStatementBalance: 149500,
    });

    assert.equal(r.status, STATUS.INTERNAL_DISCREPANCY);
    // ...but the bank difference is still reported rather than hidden.
    assert.equal(r.comparisons.bookVsBank.agree, false);
  });

  test('every pairwise comparison is reported, not just the failing one', () => {
    const r = reconcile(BALANCED_CASE);
    assert.deepEqual(Object.keys(r.comparisons), ['trialVsBook', 'trialVsBank', 'bookVsBank']);
  });

  test('cents are handled exactly', () => {
    const r = reconcile({
      trialBalance: 1425800.5,
      bookBalance: 1425800.5,
      bankStatementBalance: 1438300.5,
      depositsInTransit: 0,
      outstandingChecks: 25000,
    });

    assert.equal(r.balances.reconciledBankBalance, 1413300.5);
    assert.equal(r.comparisons.trialVsBank.difference, 12500);
  });

  test('omitted deposits and cheques default to zero', () => {
    const r = reconcile({
      trialBalance: 1000,
      bookBalance: 1000,
      bankStatementBalance: 1000,
    });
    assert.equal(r.status, STATUS.BALANCED);
  });

  test('invalid input is rejected with the field name', () => {
    assert.throws(
      () => reconcile({ ...BALANCED_CASE, trialBalance: 'not a number' }),
      /trialBalance must be a number/
    );
  });
});
