/**
 * Sub-ledger compliance.
 *
 * A reconciliation can balance perfectly at the total while something is badly wrong
 * underneath it. The check that catches this looks at the individual client files rather
 * than their sum.
 *
 * The rule is simple and absolute: **no individual guaranty file may hold a negative
 * balance.** A negative balance means more has been disbursed against one client's file
 * than that client ever paid in — which means the difference came from another client's
 * money sitting in the same account. It is the most common way escrow funds go missing,
 * whether through error or theft.
 *
 * Crucially, it is invisible in the trial balance. These two accounts total the same
 * $120,000, and only one of them is sound:
 *
 *     Smith  50,000     Smith  55,000
 *     Jones  30,000     Jones  70,000
 *     Davis  40,000     Davis  -5,000   <- a client's money has been spent
 *     -------------     -------------
 *           120,000           120,000
 *
 * State rules require an agency to be able to demonstrate this has not happened. Texas TDI
 * Rule P-27 makes the certification explicit; California and Florida carry equivalents.
 */

import { formatUSD } from '../utils/money.js';

export const VIOLATION = {
  NEGATIVE_FILE_BALANCE: 'NEGATIVE_FILE_BALANCE',
};

/**
 * Inspect the open files behind a trial balance.
 *
 * @param {Array<{fileNumber: string, partyName: string, balance: number}>} files open files
 * @returns {{compliant: boolean, openFileCount: number, violations: Array}}
 */
export function checkSubLedgers(files = []) {
  const negatives = files.filter((file) => Number(file.balance) < 0);

  const violations = negatives.map((file) => ({
    code: VIOLATION.NEGATIVE_FILE_BALANCE,
    fileNumber: file.fileNumber,
    partyName: file.partyName,
    balance: file.balance,
    message:
      `File ${file.fileNumber}${file.partyName ? ` (${file.partyName})` : ''} holds ` +
      `${formatUSD(Math.round(file.balance * 100))}. A negative file balance means this ` +
      `client's disbursements exceeded their deposits, so the difference was funded by ` +
      `another client's money in the same account.`,
  }));

  return {
    compliant: violations.length === 0,
    openFileCount: files.length,
    violations,
  };
}

/** The finding shown when one or more files hold a negative balance. */
export function diagnoseNonCompliance(violations) {
  const count = violations.length;
  const total = violations.reduce((sum, v) => sum + Math.abs(v.balance), 0);

  return {
    headline:
      count === 1
        ? `One client file holds a negative balance`
        : `${count} client files hold negative balances`,
    detail:
      `${formatUSD(Math.round(total * 100))} has been disbursed beyond what those clients ` +
      'paid in, which means another client’s money funded it. The totals may still ' +
      'agree — this cannot be seen in the trial balance, only in the individual files.',
    possibleCauses: [
      'A disbursement was posted against the wrong file number.',
      'A file was closed and paid out before its funds had cleared.',
      'Funds were deliberately moved between client files.',
    ],
    recommendedAction:
      'Identify the misposted entry and correct it. If funds genuinely left the account ' +
      'against a file that had none, the shortage must be made good from operating funds.',
    isShortage: false,
  };
}
