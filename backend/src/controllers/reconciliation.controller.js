/**
 * Reconciliation controller.
 *
 * Reads the request, calls the service, stores the outcome, shapes the response.
 * It contains no reconciliation logic of its own — that lives in services/, which knows
 * nothing about HTTP and can therefore be tested and reused without a server.
 */

import { reconcile } from '../services/reconciliation.service.js';
import * as reconciliations from '../db/reconciliation.repository.js';
import * as accounts from '../db/account.repository.js';
import * as guarantyFiles from '../db/guarantyFile.repository.js';
import { requireFields, requireIsoDate, ValidationError } from '../utils/validation.js';

const REQUIRED = ['escrowAccountId', 'runDate', 'bookBalance', 'bankStatementBalance'];

/** POST /api/v1/reconciliations — run a reconciliation and store it. */
export async function createReconciliation(req, res) {
  const body = req.body ?? {};

  requireFields(body, REQUIRED);
  requireIsoDate(body.runDate, 'runDate');

  const escrowAccountId = Number(body.escrowAccountId);
  if (!Number.isInteger(escrowAccountId) || escrowAccountId < 1) {
    throw new ValidationError('escrowAccountId must be a positive integer.');
  }

  const account = await accounts.findById(escrowAccountId);
  if (!account) {
    throw new ValidationError(`No escrow account with id ${escrowAccountId}.`);
  }

  // Once an account holds guaranty files, the trial balance is their sum and is not
  // accepted from the request. A figure that can be typed can be typed wrongly, and the
  // individual files are what make the negative-balance check possible at all.
  const ledger = await guarantyFiles.summariseAccount(escrowAccountId);
  const hasFiles = ledger.openFileCount > 0;

  if (!hasFiles && body.trialBalance === undefined) {
    throw new ValidationError(
      'trialBalance is required until this account has guaranty files to compute it from.'
    );
  }

  let result;
  try {
    result = reconcile({
      ...body,
      trialBalance: hasFiles ? ledger.trialBalance : body.trialBalance,
      openFiles: ledger.openFiles,
    });
  } catch (err) {
    // The engine rejects malformed amounts. That is the caller's mistake, not ours.
    if (err instanceof RangeError) throw new ValidationError(err.message);
    throw err;
  }

  const saved = await reconciliations.save({
    escrowAccountId,
    runDate: body.runDate,
    result,
    ledger,
    notes: {
      depositsNote: body.depositsNote,
      checksNote: body.checksNote,
      hasDeposits: body.hasDeposits,
      hasChecks: body.hasChecks,
    },
  });
  res.status(201).json({ data: saved });
}

/** GET /api/v1/reconciliations/:id */
export async function getReconciliation(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    throw new ValidationError('id must be a positive integer.');
  }

  const record = await reconciliations.findById(id);
  if (!record) {
    return res.status(404).json({ error: `No reconciliation with id ${id}.` });
  }

  return res.json({ data: record });
}
