/**
 * Local preview of a reconciliation.
 *
 * Mirrors the backend engine so the screen can respond as figures are typed. It is
 * feedback only — nothing computed here is ever stored, and the authoritative result
 * always comes back from the API, which is the one place the rules live.
 *
 * Kept deliberately small: the wording of every finding stays on the server, so there is
 * no second copy of the diagnosis text to drift out of step.
 */

const toCents = (dollars) => Math.round(Number(dollars || 0) * 100);
const toDollars = (cents) => cents / 100;

export function previewReconciliation(values, openFiles = []) {
  const trial = toCents(values.trialBalance);
  const book = toCents(values.bookBalance);
  const reconciled =
    toCents(values.bankStatementBalance) +
    toCents(values.depositsInTransit) -
    toCents(values.outstandingChecks);

  const compare = (cents) => ({ difference: toDollars(cents), agree: cents === 0 });
  const trialVsBook = trial - book;
  const trialVsBank = trial - reconciled;

  // A negative client file outranks any difference between totals: it means one client's
  // money paid another's disbursement, and it is invisible in the trial balance.
  const negativeFiles = openFiles.filter((file) => Number(file.balance) < 0);

  let status = 'BALANCED';
  if (negativeFiles.length > 0) status = 'NON_COMPLIANT';
  else if (trialVsBook !== 0) status = 'INTERNAL_DISCREPANCY';
  else if (trialVsBank !== 0) status = 'BANK_VARIANCE';

  return {
    status,
    negativeFiles,
    balances: {
      trialBalance: toDollars(trial),
      bookBalance: toDollars(book),
      bankStatementBalance: toDollars(toCents(values.bankStatementBalance)),
      depositsInTransit: toDollars(toCents(values.depositsInTransit)),
      outstandingChecks: toDollars(toCents(values.outstandingChecks)),
      reconciledBankBalance: toDollars(reconciled),
    },
    comparisons: {
      trialVsBook: compare(trialVsBook),
      trialVsBank: compare(trialVsBank),
      bookVsBank: compare(book - reconciled),
    },
  };
}

/**
 * The statutory reimbursement window.
 *
 * A shortage disclosed by a reconciliation must be repaid to the escrow account within
 * 45 days of the bank statement date.
 */
export const REIMBURSEMENT_DAYS = 45;

export function reimbursementDeadline(runDate) {
  if (!runDate) return null;

  const statement = new Date(`${runDate}T00:00:00Z`);
  if (Number.isNaN(statement.getTime())) return null;

  const due = new Date(statement);
  due.setUTCDate(due.getUTCDate() + REIMBURSEMENT_DAYS);

  const todayUtc = new Date();
  const midnight = Date.UTC(todayUtc.getFullYear(), todayUtc.getMonth(), todayUtc.getDate());
  const days = Math.ceil((due.getTime() - midnight) / 86_400_000);

  return {
    due: due.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    days: Math.max(days, 0),
    overdue: days < 0,
  };
}
