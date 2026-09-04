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

/**
 * Sort accounts into what needs doing, in the order it needs doing.
 *
 * Urgency, not the alphabet. A shortage carries a statutory clock — it must be repaid within
 * 45 days of the statement date — so anything with a running deadline is separated out and
 * ordered by how little time is left. Everything else that is wrong follows, most serious
 * first, and accounts nobody has touched this period come after that.
 *
 * A negative client file ranks above a difference between totals: it means one client's money
 * paid another's disbursement, and unlike a variance it is invisible in the figures.
 */

const SEVERITY = { NON_COMPLIANT: 0, INTERNAL_DISCREPANCY: 1, BANK_VARIANCE: 2 };

export function triageAccounts(accounts, deadlineFor) {
  const dueSoon = [];
  const attention = [];
  const notStarted = [];
  const complete = [];

  for (const account of accounts) {
    const latest = account.latest;

    if (!latest) {
      notStarted.push({ account });
      continue;
    }
    if (latest.status === 'BALANCED') {
      complete.push({ account, latest });
      continue;
    }

    const deadline = latest.diagnosis?.isShortage ? deadlineFor(latest.runDate) : null;
    const entry = { account, latest, deadline, summary: describe(latest) };

    if (deadline) dueSoon.push(entry);
    else attention.push(entry);
  }

  dueSoon.sort((a, b) => a.deadline.days - b.deadline.days);
  attention.sort((a, b) => (SEVERITY[a.latest.status] ?? 9) - (SEVERITY[b.latest.status] ?? 9));

  return { dueSoon, attention, notStarted, complete };
}

/** One line saying what is wrong with an account. */
function describe(latest) {
  const { status, comparisons, ledger } = latest;

  if (status === 'NON_COMPLIANT') {
    const files = ledger?.negativeFiles ?? [];
    const names = files.map((f) => f.fileNumber).filter(Boolean);
    return names.length
      ? `Negative client file — ${names.join(', ')}`
      : 'A client file holds a negative balance';
  }

  if (status === 'INTERNAL_DISCREPANCY') {
    return `Your own records differ by ${formatUSD(Math.abs(comparisons.trialVsBook.difference))}`;
  }

  const gap = comparisons.trialVsBank.difference;
  return gap > 0
    ? `Short ${formatUSD(gap)}`
    : `Holding ${formatUSD(-gap)} more than the books account for`;
}
