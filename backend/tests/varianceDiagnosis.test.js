import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIRECTION,
  SHORTAGE_REIMBURSEMENT_DAYS,
  diagnoseBalanced,
  diagnoseBankVariance,
  diagnoseInternalDiscrepancy,
} from '../src/services/varianceDiagnosis.service.js';

describe('variance diagnosis', () => {
  test('a bank that is short reports the regulation causes for a low bank balance', () => {
    const d = diagnoseBankVariance(1250000); // internal exceeds bank by $12,500

    assert.equal(d.direction, DIRECTION.BANK_LOWER);
    assert.equal(d.isShortage, true);
    assert.match(d.headline, /short by \$12,500\.00/);
    assert.equal(d.possibleCauses.length, 2);
    assert.match(d.possibleCauses[0], /bank charged fees/i);
    assert.match(d.possibleCauses[1], /deposited into a different bank account/i);
  });

  test('a shortage cites the 45-day reimbursement window', () => {
    const d = diagnoseBankVariance(1250000);
    assert.match(d.recommendedAction, new RegExp(`${SHORTAGE_REIMBURSEMENT_DAYS} days`));
  });

  test('a bank holding too much reports the regulation causes for a high bank balance', () => {
    const d = diagnoseBankVariance(-500000); // bank exceeds internal by $5,000

    assert.equal(d.direction, DIRECTION.BANK_HIGHER);
    assert.equal(d.isShortage, false);
    assert.match(d.possibleCauses[0], /operating funds/i);
    assert.match(d.possibleCauses[1], /belonged in a different account/i);
  });

  test('an internal discrepancy points at bookkeeping, not at the bank', () => {
    const d = diagnoseInternalDiscrepancy(-3000000); // book exceeds trial by $30,000

    assert.match(d.headline, /own records disagree/i);
    assert.match(d.recommendedAction, /journals/i);
    assert.equal(d.isShortage, false);
    assert.ok(d.possibleCauses.some((c) => /never posted to an individual file/i.test(c)));
  });

  test('a balanced result asks for no action', () => {
    const d = diagnoseBalanced();
    assert.equal(d.direction, DIRECTION.BALANCED);
    assert.equal(d.recommendedAction, 'No action required.');
    assert.deepEqual(d.possibleCauses, []);
  });
});
