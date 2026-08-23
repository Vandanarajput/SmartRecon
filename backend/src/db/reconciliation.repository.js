/**
 * Reconciliation storage.
 *
 * The service works in dollars, the database stores integer cents, and the conversion
 * happens here. Services hand this module plain result objects and get plain result
 * objects back; they never see a row or a column name.
 */

import { query } from './database.js';
import { toCents } from '../utils/money.js';
import { toReconciliation } from './account.repository.js';

const COLUMNS = `
  id AS rec_id, escrow_account_id, run_date, status,
  trial_balance_cents, book_balance_cents, bank_statement_balance_cents,
  deposits_in_transit_cents, outstanding_checks_cents, reconciled_bank_balance_cents,
  trial_vs_book_cents, trial_vs_bank_cents, book_vs_bank_cents,
  diagnosis_headline, diagnosis_detail, diagnosis_causes,
  recommended_action, is_shortage, deposits_note, checks_note,
  has_deposits, has_checks, open_file_count, negative_files, created_at
`;

/**
 * Store a reconciliation.
 *
 * Re-running the same account on the same statement date overwrites rather than
 * duplicating — a reconciliation is a statement of fact about one period, and correcting
 * a mistyped figure should not leave two contradictory records behind.
 */
export async function save({ escrowAccountId, runDate, result, notes = {}, ledger = {} }) {
  const { balances: b, comparisons: c, diagnosis: g, status } = result;

  const { rows } = await query(
    `INSERT INTO reconciliations (
       escrow_account_id, run_date,
       trial_balance_cents, book_balance_cents, bank_statement_balance_cents,
       deposits_in_transit_cents, outstanding_checks_cents,
       trial_vs_book_cents, trial_vs_bank_cents, book_vs_bank_cents,
       status, diagnosis_headline, diagnosis_detail, diagnosis_causes,
       recommended_action, is_shortage, deposits_note, checks_note,
       has_deposits, has_checks, open_file_count, negative_files
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
     ON CONFLICT (escrow_account_id, run_date) DO UPDATE SET
       trial_balance_cents          = EXCLUDED.trial_balance_cents,
       book_balance_cents           = EXCLUDED.book_balance_cents,
       bank_statement_balance_cents = EXCLUDED.bank_statement_balance_cents,
       deposits_in_transit_cents    = EXCLUDED.deposits_in_transit_cents,
       outstanding_checks_cents     = EXCLUDED.outstanding_checks_cents,
       trial_vs_book_cents          = EXCLUDED.trial_vs_book_cents,
       trial_vs_bank_cents          = EXCLUDED.trial_vs_bank_cents,
       book_vs_bank_cents           = EXCLUDED.book_vs_bank_cents,
       status                       = EXCLUDED.status,
       diagnosis_headline           = EXCLUDED.diagnosis_headline,
       diagnosis_detail             = EXCLUDED.diagnosis_detail,
       diagnosis_causes             = EXCLUDED.diagnosis_causes,
       recommended_action           = EXCLUDED.recommended_action,
       is_shortage                  = EXCLUDED.is_shortage,
       deposits_note                = EXCLUDED.deposits_note,
       checks_note                  = EXCLUDED.checks_note,
       has_deposits                 = EXCLUDED.has_deposits,
       has_checks                   = EXCLUDED.has_checks,
       open_file_count              = EXCLUDED.open_file_count,
       negative_files               = EXCLUDED.negative_files,
       updated_at                   = NOW()
     RETURNING ${COLUMNS}`,
    [
      escrowAccountId, runDate,
      toCents(b.trialBalance), toCents(b.bookBalance), toCents(b.bankStatementBalance),
      toCents(b.depositsInTransit), toCents(b.outstandingChecks),
      toCents(c.trialVsBook.difference), toCents(c.trialVsBank.difference), toCents(c.bookVsBank.difference),
      status, g.headline, g.detail, JSON.stringify(g.possibleCauses),
      g.recommendedAction, g.isShortage,
      notes.depositsNote ?? '', notes.checksNote ?? '',
      notes.hasDeposits ?? false, notes.hasChecks ?? false,
      ledger.openFileCount ?? 0, JSON.stringify(result.compliance?.violations ?? []),
    ]
  );

  return toReconciliation(rows[0]);
}

/** Reconciliations for one account, newest first. */
export async function findByAccount(escrowAccountId, limit = 50) {
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM reconciliations
      WHERE escrow_account_id = $1
      ORDER BY run_date DESC, id DESC
      LIMIT $2`,
    [escrowAccountId, limit]
  );
  return rows.map(toReconciliation);
}

/** A single reconciliation, or null. */
export async function findById(id) {
  const { rows } = await query(`SELECT ${COLUMNS} FROM reconciliations WHERE id = $1`, [id]);
  return rows[0] ? toReconciliation(rows[0]) : null;
}
