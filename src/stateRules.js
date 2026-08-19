const STATE_RULES = {
  TX: {
    stateName: 'Texas',
    regulatoryBody: 'Texas Department of Insurance (TDI)',
    statuteReference: 'TDI Rule P-27',
    enforceSubLedgers: true,
    allowNegativeSubLedgers: false,
    shortageReimbursementDays: 45,
    affidavitText: 'Certified under TDI Rule P-27. No individual escrow sub-ledger balance reflects a negative balance.'
  },
  CA: {
    stateName: 'California',
    regulatoryBody: 'Department of Financial Protection & Innovation (DFPI)',
    statuteReference: 'California Insurance Code § 12413.5',
    enforceSubLedgers: true,
    allowNegativeSubLedgers: false,
    shortageReimbursementDays: 45,
    affidavitText: 'Certified under CA Insurance Code § 12413.5. 45-day aging exceptions flagged for DFPI submission.'
  },
  FL: {
    stateName: 'Florida',
    regulatoryBody: 'Florida Office of Insurance Regulation (FLOIR)',
    statuteReference: 'Rule 69O-186.008',
    enforceSubLedgers: true,
    allowNegativeSubLedgers: false,
    shortageReimbursementDays: 45,
    affidavitText: 'Certified under Florida Administrative Code Rule 69O-186.008.'
  },
  DEFAULT: {
    stateName: 'ALTA Standard Jurisdiction',
    regulatoryBody: 'ALTA Best Practices Council',
    statuteReference: 'ALTA Best Practices Pillar 2',
    enforceSubLedgers: true,
    allowNegativeSubLedgers: false,
    shortageReimbursementDays: 45,
    affidavitText: 'Certified under ALTA Best Practices Framework Pillar 2.'
  }
};

function getStateRules(code) {
  return STATE_RULES[(code || '').toUpperCase()] || STATE_RULES.DEFAULT;
}

function evaluateCompliance(rules, subLedgerBalances = []) {
  const violations = [];
  if (rules.enforceSubLedgers && !rules.allowNegativeSubLedgers) {
    const negatives = subLedgerBalances.filter((l) => Number(l.balance) < 0);
    for (const neg of negatives) {
      violations.push({
        code: 'NEGATIVE_SUBLEDGER',
        fileNumber: neg.fileNumber,
        balance: neg.balance,
        statute: rules.statuteReference
      });
    }
  }
  return { compliant: violations.length === 0, violations };
}

module.exports = { getStateRules, evaluateCompliance, STATE_RULES };
