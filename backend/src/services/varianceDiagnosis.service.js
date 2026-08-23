/**
 * Variance diagnosis.
 *
 * Turns a numerical difference into a plain-language explanation of what most likely
 * caused it. The causes below are taken directly from the regulation, which states that
 * the *direction* of a mismatch narrows the possibilities:
 *
 *   Bank higher than the other two:
 *     - operating funds are being held in the escrow account
 *     - funds were deposited here that belonged in a different account
 *
 *   Bank lower than the other two:
 *     - the account was debited for bank charges such as wire fees or printed checks
 *     - funds were disbursed from here but deposited into another account
 *
 * This module performs no arithmetic. It receives an already-computed result and
 * interprets it.
 */

import { formatUSD } from '../utils/money.js';

/** Days within which a shortage must be reimbursed, per the regulation. */
export const SHORTAGE_REIMBURSEMENT_DAYS = 45;

export const DIRECTION = {
  BALANCED: 'BALANCED',
  BANK_LOWER: 'BANK_LOWER',
  BANK_HIGHER: 'BANK_HIGHER',
};

const BANK_LOWER_CAUSES = [
  'The bank charged fees — wire fees, printed cheques, monthly service charges — that were never recorded in the books.',
  'Funds were disbursed from this account but deposited into a different bank account.',
];

const BANK_HIGHER_CAUSES = [
  'Operating funds are being held in the escrow account. Escrow accounts must contain only client funds.',
  'A deposit was paid into this account that belonged in a different account.',
];

const INTERNAL_CAUSES = [
  'A receipt or disbursement was entered in the journal but never posted to an individual file.',
  'An entry was posted to the wrong file number.',
  'A file balance was adjusted directly without a matching journal entry.',
];

/**
 * Explain a mismatch between the trial balance and the book balance.
 *
 * Both of these come from the agency's own accounting records and are supposed to be
 * prepared independently. When they disagree, the fault is internal — no amount of bank
 * data will resolve it, and the regulation is explicit that the three-way comparison is
 * ineffective until each component is prepared correctly. This is therefore reported as
 * the priority finding and the bank comparison is treated as not yet meaningful.
 *
 * @param {number} differenceCents trial balance minus book balance, in cents
 */
export function diagnoseInternalDiscrepancy(differenceCents) {
  const magnitude = formatUSD(Math.abs(differenceCents));
  const trialIsHigher = differenceCents > 0;

  return {
    direction: DIRECTION.BALANCED,
    headline: `Your own records disagree by ${magnitude}.`,
    detail:
      `The trial balance ${trialIsHigher ? 'exceeds' : 'is below'} the book balance by ` +
      `${magnitude}. Both figures come from your internal accounting and should match ` +
      'before the bank is considered at all.',
    possibleCauses: INTERNAL_CAUSES,
    recommendedAction:
      'Reconcile the receipts and disbursements journals against the individual file ' +
      'balances to find the unposted or misposted entry. Re-run once they agree.',
    isShortage: false,
  };
}

/**
 * Explain a mismatch between the internal records and the reconciled bank balance.
 *
 * @param {number} differenceCents internal balance minus reconciled bank balance, in cents
 */
export function diagnoseBankVariance(differenceCents) {
  const magnitude = formatUSD(Math.abs(differenceCents));
  const bankIsLower = differenceCents > 0;

  if (bankIsLower) {
    return {
      direction: DIRECTION.BANK_LOWER,
      headline: `The account is short by ${magnitude}.`,
      detail:
        `The bank reconciles to ${magnitude} less than your books say you are holding. ` +
        'Client money is missing from the account.',
      possibleCauses: BANK_LOWER_CAUSES,
      recommendedAction:
        `Identify and correct the cause. A confirmed shortage must be reimbursed to the ` +
        `account within ${SHORTAGE_REIMBURSEMENT_DAYS} days of the bank statement date.`,
      isShortage: true,
    };
  }

  return {
    direction: DIRECTION.BANK_HIGHER,
    headline: `The account holds ${magnitude} more than it should.`,
    detail:
      `The bank reconciles to ${magnitude} more than your books account for. There is ` +
      'money in the escrow account that is not attributable to a client file.',
    possibleCauses: BANK_HIGHER_CAUSES,
    recommendedAction:
      'Trace the excess and move it to the correct account. An escrow account may hold ' +
      'only funds belonging to specific guaranty files.',
    isShortage: false,
  };
}

/** Explanation returned when all three balances agree. */
export function diagnoseBalanced() {
  return {
    direction: DIRECTION.BALANCED,
    headline: 'All three balances agree.',
    detail:
      'The trial balance, the book balance and the reconciled bank balance are equal. ' +
      'The account is in balance.',
    possibleCauses: [],
    recommendedAction: 'No action required.',
    isShortage: false,
  };
}
