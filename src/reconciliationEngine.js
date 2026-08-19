const { getStateRules, evaluateCompliance } = require('./stateRules');

function toCents(x) {
  return Math.round(Number(x || 0) * 100);
}
function toDollars(cents) {
  return cents / 100;
}

function computeThreeWay({ trialBalance, bankStatementBalance, depositsInTransit = 0, outstandingChecks = 0 }) {
  const trialCents = toCents(trialBalance);
  const reconciledCents = toCents(bankStatementBalance) + toCents(depositsInTransit) - toCents(outstandingChecks);
  const varianceCents = trialCents - reconciledCents;
  return {
    reconciledBankBalance: toDollars(reconciledCents),
    variance: toDollars(varianceCents),
    status: varianceCents === 0 ? 'BALANCED' : 'VARIANCE_DETECTED'
  };
}

function classifyVariance({ variance }) {
  if (variance === 0) return { direction: 'BALANCED', hint: null };
  if (variance < 0) {
    return {
      direction: 'BANK_HIGH',
      hint: 'Bank balance exceeds book/trial. Likely operating funds mixed in, or a deposit that belonged in another account.'
    };
  }
  return {
    direction: 'BANK_LOW',
    hint: 'Bank balance is short of book/trial. Likely uncharged bank fees, or a disbursement that landed in a different account.'
  };
}

function runReconciliation({ inputs, stateCode, subLedgerBalances }) {
  const rules = getStateRules(stateCode);
  const math = computeThreeWay(inputs);
  const compliance = evaluateCompliance(rules, subLedgerBalances);
  const hint = classifyVariance(math);

  let finalStatus = math.status;
  if (finalStatus === 'BALANCED' && !compliance.compliant) finalStatus = 'NON_COMPLIANT';

  return { ...math, status: finalStatus, hint, rules, compliance };
}

module.exports = { computeThreeWay, classifyVariance, runReconciliation };
