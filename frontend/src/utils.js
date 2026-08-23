/**
 * Display helpers shared across components.
 */

/** Format a dollar number as US currency. */
export function formatUSD(value) {
  return Number(value ?? 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

/** Format a dollar number as a plain figure, for editable inputs. */
export function formatPlain(value) {
  return Number(value ?? 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Parse a typed figure back to a number, tolerating commas and a currency symbol. */
export function parseAmount(text) {
  const n = parseFloat(String(text ?? '').replace(/[,$\s]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Strip anything that is not part of a number.
 *
 * Applied as the user types on the three figures that can only ever be amounts, so a
 * stray letter never reaches the field. Deliberately permissive about *partial* input:
 * "12." is allowed through because it is a legitimate halfway state while typing "12.50".
 * Rejecting it would make the decimal point impossible to enter.
 */
export function sanitiseNumeric(text) {
  let cleaned = String(text ?? '').replace(/[^0-9.-]/g, '');

  const negative = cleaned.startsWith('-');
  cleaned = cleaned.replace(/-/g, '');

  // Collapse any extra decimal points into the first one.
  const parts = cleaned.split('.');
  if (parts.length > 2) cleaned = `${parts[0]}.${parts.slice(1).join('')}`;

  // Money carries at most two decimal places.
  const [whole, fraction] = cleaned.split('.');
  if (fraction !== undefined) cleaned = `${whole}.${fraction.slice(0, 2)}`;

  return negative ? `-${cleaned}` : cleaned;
}

/** Today as YYYY-MM-DD in local time. */
export function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/**
 * Presentation for each reconciliation status.
 * `tone` drives colour; the copy explains what the status means in plain terms.
 */
export const STATUS_META = {
  BALANCED: { label: 'IN BALANCE', tone: 'good', short: 'In balance' },
  INTERNAL_DISCREPANCY: { label: 'INTERNAL DISCREPANCY', tone: 'violet', short: 'Internal' },
  BANK_VARIANCE: { label: 'BANK VARIANCE', tone: 'bad', short: 'Bank variance' },
  NON_COMPLIANT: { label: 'NEGATIVE FILE', tone: 'bad', short: 'Negative file' },
};

/** Sidebar summary line for an account's latest reconciliation. */
export function summarise(latest) {
  if (!latest) return { line: 'Not started', note: 'Awaiting figures', tone: 'new' };

  const { status, comparisons, diagnosis } = latest;
  if (status === 'BALANCED') {
    return { line: 'In balance', note: 'Reconciled', tone: 'good' };
  }
  if (status === 'NON_COMPLIANT') {
    return { line: 'Negative client file', note: 'Client money misapplied', tone: 'bad' };
  }
  if (status === 'INTERNAL_DISCREPANCY') {
    return {
      line: `Internal · ${formatUSD(Math.abs(comparisons.trialVsBook.difference))}`,
      note: 'Not a shortage',
      tone: 'violet',
    };
  }
  const d = comparisons.trialVsBank.difference;
  return {
    line: d > 0 ? `Short ${formatUSD(d)}` : `Excess ${formatUSD(-d)}`,
    note: diagnosis.isShortage ? 'Reimbursement due' : 'Not a shortage',
    tone: d > 0 ? 'bad' : 'amber',
  };
}

/**
 * The five figures, asked one at a time.
 *
 * Components 1 and 2 come from the agency's own accounting and the regulation requires
 * them to be prepared independently — hence the warning not to copy one from the other.
 */
export const STEPS = [
  {
    key: 'trialBalance',
    source: 'FROM YOUR ACCOUNTING · 1 OF 3',
    question: 'What do your open files total?',
    lead: 'Add up the balance of every open guaranty file. No dummy files, no bank charges, no operating funds — only client money.',
    help: 'This is your escrow trial balance.',
  },
  {
    key: 'bookBalance',
    source: 'FROM YOUR ACCOUNTING · 2 OF 3',
    question: 'What do your journals say?',
    lead: "Last period's closing balance, plus receipts, minus disbursements. Work it out independently — do not copy the figure above.",
    help: 'This is your book balance. It should match the trial balance.',
  },
  {
    key: 'bankStatementBalance',
    source: 'FROM THE BANK · 3 OF 3',
    question: 'What does the statement say?',
    lead: 'The closing balance printed on the bank statement, before any adjustments.',
    help: 'Take this straight from the statement.',
  },
  {
    key: 'depositsInTransit',
    answerKey: 'hasDeposits',
    noteKey: 'depositsNote',
    noteLabel: 'Which deposits?',
    notePlaceholder: 'e.g. DEP-4471 wire, DEP-4472 cheque',
    amountLabel: 'Total of those deposits',
    noAnswer: 'No deposits were in transit at the statement date.',
    source: 'FROM THE BANK · 3 OF 3',
    question: 'Anything deposited but not yet posted?',
    lead: 'Money you have paid in that the bank has not shown yet. Each item should appear on next month’s statement.',
    help: 'Deposits in transit.',
  },
  {
    key: 'outstandingChecks',
    answerKey: 'hasChecks',
    noteKey: 'checksNote',
    noteLabel: 'Which cheques?',
    notePlaceholder: 'e.g. 1055, 1056, 1057',
    amountLabel: 'Total of those cheques',
    noAnswer: 'No cheques were outstanding at the statement date.',
    source: 'FROM THE BANK · 3 OF 3',
    question: 'Any cheques not yet cashed?',
    lead: 'Cheques you have written that have not cleared. The money is committed even though it has not left the account.',
    help: 'Outstanding cheques.',
  },
];
