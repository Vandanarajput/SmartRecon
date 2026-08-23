/**
 * Three-way escrow reconciliation.
 *
 * The regulation requires three independently prepared balances to be compared:
 *
 *   1. Escrow trial balance   — the sum of every open guaranty file's balance
 *   2. Book balance           — previous balance + receipts - disbursements
 *   3. Reconciled bank balance — bank statement + deposits in transit - outstanding cheques
 *
 * Components 1 and 2 both come from the agency's own accounting but are built by
 * completely different methods, which is what makes their agreement meaningful. Component
 * 3 comes from outside the agency and is the figure that cannot be adjusted internally.
 *
 * Order matters. The regulation states that if the individual components are not prepared
 * correctly, the three-way comparison is ineffective at detecting a true out-of-balance
 * condition. So internal consistency (1 vs 2) is checked first: if the agency's own two
 * records disagree, that is the finding, and comparing either of them against the bank is
 * premature.
 *
 * Comparing only the trial balance against the bank — omitting the book balance — is a
 * two-way reconciliation. It cannot detect an error that lives entirely inside the
 * agency's own records, such as a receipt banked and journalled but never posted to a file.
 *
 * All arithmetic is performed in integer cents. See utils/money.js.
 */

import { toCents, toDollars } from '../utils/money.js';
import {
  diagnoseBalanced,
  diagnoseBankVariance,
  diagnoseInternalDiscrepancy,
} from './varianceDiagnosis.service.js';
import { checkSubLedgers, diagnoseNonCompliance } from './complianceCheck.service.js';

export const STATUS = {
  /** All three balances agree and no individual file is negative. */
  BALANCED: 'BALANCED',
  /** An individual client file holds a negative balance. */
  NON_COMPLIANT: 'NON_COMPLIANT',
  /** Trial balance and book balance disagree — an internal bookkeeping fault. */
  INTERNAL_DISCREPANCY: 'INTERNAL_DISCREPANCY',
  /** Internal records agree with each other but not with the bank. */
  BANK_VARIANCE: 'BANK_VARIANCE',
};

/**
 * Compute the reconciled bank balance.
 *
 * Deposits in transit are added because the money is genuinely the agency's even though
 * the bank has not posted it yet. Outstanding cheques are subtracted because that money is
 * already committed even though it has not left the account yet. The result is the account's
 * true cash position, which the regulation calls the actual available cash balance.
 */
function computeReconciledBank({ bankStatementCents, depositsInTransitCents, outstandingChecksCents }) {
  return bankStatementCents + depositsInTransitCents - outstandingChecksCents;
}

/**
 * Run a three-way reconciliation.
 *
 * @param {object} input dollar amounts
 * @param {number|string} input.trialBalance
 * @param {number|string} input.bookBalance
 * @param {number|string} input.bankStatementBalance
 * @param {number|string} [input.depositsInTransit]
 * @param {number|string} [input.outstandingChecks]
 * @param {Array} [input.openFiles] the guaranty files behind the trial balance
 * @returns {object} balances, the three comparisons, compliance, status and diagnosis
 */
export function reconcile(input) {
  const trialCents = toCents(input.trialBalance, 'trialBalance');
  const bookCents = toCents(input.bookBalance, 'bookBalance');
  const bankStatementCents = toCents(input.bankStatementBalance, 'bankStatementBalance');
  const depositsInTransitCents = toCents(input.depositsInTransit, 'depositsInTransit');
  const outstandingChecksCents = toCents(input.outstandingChecks, 'outstandingChecks');

  const reconciledBankCents = computeReconciledBank({
    bankStatementCents,
    depositsInTransitCents,
    outstandingChecksCents,
  });

  // The three pairwise comparisons. All three are reported even though the status is
  // driven by the first two, so that nothing is hidden from the person reviewing it.
  const trialVsBookCents = trialCents - bookCents;
  const trialVsBankCents = trialCents - reconciledBankCents;
  const bookVsBankCents = bookCents - reconciledBankCents;

  // The individual files are checked before the totals. A negative client file is the most
  // serious finding available and is invisible in the trial balance, so it outranks a
  // difference between totals rather than queueing behind one.
  const compliance = checkSubLedgers(input.openFiles ?? []);

  let status;
  let diagnosis;

  if (!compliance.compliant) {
    status = STATUS.NON_COMPLIANT;
    diagnosis = diagnoseNonCompliance(compliance.violations);
  } else if (trialVsBookCents !== 0) {
    status = STATUS.INTERNAL_DISCREPANCY;
    diagnosis = diagnoseInternalDiscrepancy(trialVsBookCents);
  } else if (trialVsBankCents !== 0) {
    status = STATUS.BANK_VARIANCE;
    diagnosis = diagnoseBankVariance(trialVsBankCents);
  } else {
    status = STATUS.BALANCED;
    diagnosis = diagnoseBalanced();
  }

  return {
    status,
    balances: {
      trialBalance: toDollars(trialCents),
      bookBalance: toDollars(bookCents),
      bankStatementBalance: toDollars(bankStatementCents),
      depositsInTransit: toDollars(depositsInTransitCents),
      outstandingChecks: toDollars(outstandingChecksCents),
      reconciledBankBalance: toDollars(reconciledBankCents),
    },
    comparisons: {
      trialVsBook: { difference: toDollars(trialVsBookCents), agree: trialVsBookCents === 0 },
      trialVsBank: { difference: toDollars(trialVsBankCents), agree: trialVsBankCents === 0 },
      bookVsBank: { difference: toDollars(bookVsBankCents), agree: bookVsBankCents === 0 },
    },
    compliance,
    diagnosis,
  };
}
