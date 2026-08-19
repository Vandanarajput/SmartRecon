const test = require('node:test');
const assert = require('node:assert/strict');
const { computeThreeWay, classifyVariance, runReconciliation } = require('../src/reconciliationEngine');
const { getStateRules } = require('../src/stateRules');

test('BALANCED when all three balances agree', () => {
  const r = computeThreeWay({
    trialBalance: 1425800.50,
    bankStatementBalance: 1450800.50,
    depositsInTransit: 0,
    outstandingChecks: 25000
  });
  assert.equal(r.reconciledBankBalance, 1425800.50);
  assert.equal(r.variance, 0);
  assert.equal(r.status, 'BALANCED');
});

test('VARIANCE_DETECTED when bank is short', () => {
  const r = computeThreeWay({
    trialBalance: 1425800.50,
    bankStatementBalance: 1438300.50,
    depositsInTransit: 0,
    outstandingChecks: 25000
  });
  assert.equal(r.reconciledBankBalance, 1413300.50);
  assert.equal(r.variance, 12500);
  assert.equal(r.status, 'VARIANCE_DETECTED');
});

test('classifyVariance identifies bank-high vs bank-low', () => {
  assert.equal(classifyVariance({ variance: 0 }).direction, 'BALANCED');
  assert.equal(classifyVariance({ variance: 500 }).direction, 'BANK_LOW');
  assert.equal(classifyVariance({ variance: -500 }).direction, 'BANK_HIGH');
});

test('no floating-point drift on repeated cents', () => {
  const r = computeThreeWay({
    trialBalance: 0.1 + 0.2,
    bankStatementBalance: 0.3,
    depositsInTransit: 0,
    outstandingChecks: 0
  });
  assert.equal(r.variance, 0);
});

test('negative sub-ledger flagged as NON_COMPLIANT under TX rules even when balanced', () => {
  const r = runReconciliation({
    inputs: { trialBalance: 100, bankStatementBalance: 100, depositsInTransit: 0, outstandingChecks: 0 },
    stateCode: 'TX',
    subLedgerBalances: [{ fileNumber: 'F-1', balance: -50 }, { fileNumber: 'F-2', balance: 150 }]
  });
  assert.equal(r.variance, 0);
  assert.equal(r.status, 'NON_COMPLIANT');
  assert.equal(r.compliance.violations.length, 1);
  assert.equal(r.compliance.violations[0].code, 'NEGATIVE_SUBLEDGER');
});

test('state rules default to ALTA when jurisdiction unknown', () => {
  assert.equal(getStateRules('ZZ').stateName, 'ALTA Standard Jurisdiction');
  assert.equal(getStateRules(null).stateName, 'ALTA Standard Jurisdiction');
  assert.equal(getStateRules('tx').stateName, 'Texas');
});
