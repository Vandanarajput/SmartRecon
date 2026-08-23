/**
 * Guaranty file storage.
 *
 * A guaranty file is one client's money held in an escrow account — the buyer of a house,
 * waiting for closing. The escrow trial balance is the sum of the open ones.
 */

import { query } from './database.js';
import { toCents, toDollars } from '../utils/money.js';

const COLUMNS = `
  id, escrow_account_id, file_number, party_name, balance_cents,
  is_open, closed_at, created_at
`;

/** Every file for an account, open ones first, newest first within each group. */
export async function findByAccount(escrowAccountId, { openOnly = false } = {}) {
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM guaranty_files
      WHERE escrow_account_id = $1
        ${openOnly ? 'AND is_open = TRUE' : ''}
      ORDER BY is_open DESC, file_number`,
    [escrowAccountId]
  );
  return rows.map(toFile);
}

/**
 * The trial balance for an account, plus the detail behind it.
 *
 * Returns the negative files separately rather than making the caller hunt for them. A
 * negative balance means one client's money has paid another client's disbursement, and it
 * is invisible in the total — which is the whole reason files are held individually.
 */
export async function summariseAccount(escrowAccountId) {
  // Every file is returned, open and closed, because the screen shows both. Only the open
  // ones are summed: a closed file has been disbursed and is no longer a liability.
  const files = await findByAccount(escrowAccountId);
  const open = files.filter((file) => file.isOpen);

  const totalCents = open.reduce((sum, file) => sum + toCents(file.balance), 0);

  return {
    trialBalance: toDollars(totalCents),
    openFileCount: open.length,
    files,
    openFiles: open,
    negativeFiles: open.filter((file) => file.balance < 0),
  };
}

export async function create({ escrowAccountId, fileNumber, partyName = '', balance = 0 }) {
  const { rows } = await query(
    `INSERT INTO guaranty_files (escrow_account_id, file_number, party_name, balance_cents)
     VALUES ($1, $2, $3, $4)
     RETURNING ${COLUMNS}`,
    [escrowAccountId, fileNumber, partyName, toCents(balance, 'balance')]
  );
  return toFile(rows[0]);
}

/** Update whichever of the supplied fields are present. */
export async function update(id, { fileNumber, partyName, balance, isOpen }) {
  const { rows } = await query(
    `UPDATE guaranty_files SET
       file_number   = COALESCE($2, file_number),
       party_name    = COALESCE($3, party_name),
       balance_cents = COALESCE($4, balance_cents),
       is_open       = COALESCE($5, is_open),
       closed_at     = CASE WHEN $5 IS FALSE THEN NOW()
                            WHEN $5 IS TRUE  THEN NULL
                            ELSE closed_at END,
       updated_at    = NOW()
     WHERE id = $1
     RETURNING ${COLUMNS}`,
    [
      id,
      fileNumber ?? null,
      partyName ?? null,
      balance === undefined ? null : toCents(balance, 'balance'),
      isOpen === undefined ? null : isOpen,
    ]
  );
  return rows[0] ? toFile(rows[0]) : null;
}

export async function remove(id) {
  const { rowCount } = await query('DELETE FROM guaranty_files WHERE id = $1', [id]);
  return rowCount > 0;
}

export async function findById(id) {
  const { rows } = await query(`SELECT ${COLUMNS} FROM guaranty_files WHERE id = $1`, [id]);
  return rows[0] ? toFile(rows[0]) : null;
}

function toFile(row) {
  return {
    id: row.id,
    escrowAccountId: row.escrow_account_id,
    fileNumber: row.file_number,
    partyName: row.party_name,
    balance: toDollars(row.balance_cents),
    isOpen: row.is_open,
    closedAt: row.closed_at,
  };
}
