import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { checkSubLedgers, VIOLATION } from '../src/services/complianceCheck.service.js';
import { reconcile, STATUS } from '../src/services/reconciliation.service.js';

const SOUND = [
  { fileNumber: '2026-0771', partyName: 'Alvarez', balance: 50000 },
  { fileNumber: '2026-0778', partyName: 'Okafor', balance: 30000 },
  { fileNumber: '2026-0790', partyName: 'Whitfield', balance: 40000 },
];

/**
 * The same total, one client's money spent on another's closing. This is the case the
 * trial balance alone cannot show, and the reason files are held individually.
 */
const CONCEALED = [
  { fileNumber: '2026-0771', partyName: 'Alvarez', balance: 55000 },
  { fileNumber: '2026-0778', partyName: 'Okafor', balance: 70000 },
  { fileNumber: '2026-0790', partyName: 'Whitfield', balance: -5000 },
];

describe('sub-ledger compliance', () => {
  test('files that are all positive are compliant', () => {
    const result = checkSubLedgers(SOUND);
    assert.equal(result.compliant, true);
    assert.equal(result.openFileCount, 3);
    assert.deepEqual(result.violations, []);
  });

  test('a negative file balance is a violation', () => {
    const result = checkSubLedgers(CONCEALED);
    assert.equal(result.compliant, false);
    assert.equal(result.violations.length, 1);
    assert.equal(result.violations[0].code, VIOLATION.NEGATIVE_FILE_BALANCE);
    assert.equal(result.violations[0].fileNumber, '2026-0790');
  });

  test('the violation names the file and the client', () => {
    const [violation] = checkSubLedgers(CONCEALED).violations;
    assert.match(violation.message, /2026-0790/);
    assert.match(violation.message, /Whitfield/);
    assert.match(violation.message, /another client/i);
  });

  test('every negative file is reported, not just the first', () => {
    const result = checkSubLedgers([
      ...CONCEALED,
      { fileNumber: '2026-0801', partyName: 'Reyes', balance: -1200 },
    ]);
    assert.equal(result.violations.length, 2);
  });

  test('no files is compliant, not a violation', () => {
    assert.equal(checkSubLedgers([]).compliant, true);
    assert.equal(checkSubLedgers(undefined).compliant, true);
  });
});

describe('compliance within a reconciliation', () => {
  /** Both sets total 120,000 and reconcile identically against the bank. */
  const BANK = { bankStatementBalance: 150000, depositsInTransit: 30000, outstandingChecks: 60000 };

  test('sound files reconcile as balanced', () => {
    const result = reconcile({ trialBalance: 120000, bookBalance: 120000, ...BANK, openFiles: SOUND });
    assert.equal(result.status, STATUS.BALANCED);
    assert.equal(result.compliance.compliant, true);
  });

  test('a concealed negative file is caught even though every total agrees', () => {
    const result = reconcile({
      trialBalance: 120000,
      bookBalance: 120000,
      ...BANK,
      openFiles: CONCEALED,
    });

    // Every comparison agrees — this is exactly what a two-way check would call clean.
    assert.equal(result.comparisons.trialVsBook.agree, true);
    assert.equal(result.comparisons.trialVsBank.agree, true);
    assert.equal(result.comparisons.bookVsBank.agree, true);

    // And yet a client's money has been spent.
    assert.equal(result.status, STATUS.NON_COMPLIANT);
    assert.match(result.diagnosis.headline, /negative balance/i);
  });

  test('a negative file outranks a bank variance', () => {
    const result = reconcile({
      trialBalance: 120000,
      bookBalance: 120000,
      ...BANK,
      bankStatementBalance: 149500,
      openFiles: CONCEALED,
    });
    assert.equal(result.status, STATUS.NON_COMPLIANT);
    // ...but the bank difference is still reported rather than hidden.
    assert.equal(result.comparisons.trialVsBank.agree, false);
  });

  test('omitting files leaves the three-way result unchanged', () => {
    const result = reconcile({ trialBalance: 120000, bookBalance: 120000, ...BANK });
    assert.equal(result.status, STATUS.BALANCED);
    assert.equal(result.compliance.openFileCount, 0);
  });
});
