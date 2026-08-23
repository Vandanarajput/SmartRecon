/**
 * Escrow account controller.
 */

import * as accounts from '../db/account.repository.js';
import * as reconciliations from '../db/reconciliation.repository.js';
import { requireFields, ValidationError } from '../utils/validation.js';

/** GET /api/v1/accounts — every active account with its latest reconciliation. */
export async function listAccounts(_req, res) {
  res.json({ data: await accounts.findAllWithLatest() });
}

/** POST /api/v1/accounts */
export async function createAccount(req, res) {
  const body = req.body ?? {};
  requireFields(body, ['name', 'bankName', 'accountMasked']);
  res.status(201).json({ data: await accounts.create(body) });
}

/** GET /api/v1/accounts/:id/reconciliations — that account's history, newest first. */
export async function listAccountHistory(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    throw new ValidationError('Account id must be a positive integer.');
  }

  const account = await accounts.findById(id);
  if (!account) {
    return res.status(404).json({ error: `No account with id ${id}.` });
  }

  return res.json({ data: await reconciliations.findByAccount(id) });
}
