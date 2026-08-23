/**
 * Escrow account storage.
 *
 * Accounts are the trust bank accounts an agency holds client money in. Each one carries
 * its most recent reconciliation, because that is what the account list needs to show.
 */

import { query } from './database.js';

/**
 * Every active account with its latest reconciliation attached.
 *
 * DISTINCT ON is a Postgres feature: ordered by account then run_date descending, it
 * keeps the first row per account — the newest reconciliation — in a single pass, with
 * no correlated subquery or window function needed.
 */
const SELECT_WITH_LATEST = `
  SELECT a.id, a.name, a.bank_name, a.account_masked, a.created_at,
         r.id AS rec_id, r.run_date, r.status,
         r.trial_balance_cents, r.book_balance_cents, r.bank_statement_balance_cents,
         r.deposits_in_transit_cents, r.outstanding_checks_cents,
         r.reconciled_bank_balance_cents,
         r.trial_vs_book_cents, r.trial_vs_bank_cents, r.book_vs_bank_cents,
         r.diagnosis_headline, r.diagnosis_detail, r.diagnosis_causes,
         r.recommended_action, r.is_shortage, r.deposits_note, r.checks_note, r.has_deposits, r.has_checks, r.open_file_count, r.negative_files
    FROM escrow_accounts a
    LEFT JOIN LATERAL (
      SELECT * FROM reconciliations
       WHERE escrow_account_id = a.id
       ORDER BY run_date DESC, id DESC
       LIMIT 1
    ) r ON TRUE
   WHERE a.is_active = TRUE
   ORDER BY a.id
`;

/** All active accounts, each with its latest reconciliation (or null). */
export async function findAllWithLatest() {
  const { rows } = await query(SELECT_WITH_LATEST);
  return rows.map(toAccount);
}

/** A single account with its latest reconciliation, or null. */
export async function findById(id) {
  const { rows } = await query(
    `${SELECT_WITH_LATEST.replace('WHERE a.is_active = TRUE', 'WHERE a.id = $1')}`,
    [id]
  );
  return rows[0] ? toAccount(rows[0]) : null;
}

/** Create an account. */
export async function create({ name, bankName, accountMasked }) {
  const { rows } = await query(
    `INSERT INTO escrow_accounts (name, bank_name, account_masked)
     VALUES ($1, $2, $3)
     RETURNING id, name, bank_name, account_masked, created_at`,
    [name, bankName, accountMasked]
  );
  return { ...toAccount(rows[0]), latest: null };
}

function toAccount(row) {
  return {
    id: row.id,
    name: row.name,
    bankName: row.bank_name,
    accountMasked: row.account_masked,
    createdAt: row.created_at,
    latest: row.rec_id ? toReconciliation(row) : null,
  };
}

/** Shared with reconciliation.repository — both read the same column names. */
export function toReconciliation(row) {
  const d = (c) => c / 100;
  return {
    id: row.rec_id ?? row.id,
    runDate: row.run_date, // already 'YYYY-MM-DD'; see the DATE parser in database.js
    status: row.status,
    balances: {
      trialBalance: d(row.trial_balance_cents),
      bookBalance: d(row.book_balance_cents),
      bankStatementBalance: d(row.bank_statement_balance_cents),
      depositsInTransit: d(row.deposits_in_transit_cents),
      outstandingChecks: d(row.outstanding_checks_cents),
      reconciledBankBalance: d(row.reconciled_bank_balance_cents),
    },
    comparisons: {
      trialVsBook: { difference: d(row.trial_vs_book_cents), agree: row.trial_vs_book_cents === 0 },
      trialVsBank: { difference: d(row.trial_vs_bank_cents), agree: row.trial_vs_bank_cents === 0 },
      bookVsBank: { difference: d(row.book_vs_bank_cents), agree: row.book_vs_bank_cents === 0 },
    },
    diagnosis: {
      headline: row.diagnosis_headline,
      detail: row.diagnosis_detail,
      possibleCauses: row.diagnosis_causes ?? [],
      recommendedAction: row.recommended_action,
      isShortage: row.is_shortage,
    },
    notes: {
      depositsNote: row.deposits_note ?? '',
      checksNote: row.checks_note ?? '',
      hasDeposits: row.has_deposits ?? false,
      hasChecks: row.has_checks ?? false,
    },
    ledger: {
      openFileCount: row.open_file_count ?? 0,
      negativeFiles: row.negative_files ?? [],
    },
  };
}
