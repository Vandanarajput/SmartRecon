/**
 * Guaranty file controller.
 *
 * A guaranty file is one client's money held in an escrow account. Their open balances sum
 * to the escrow trial balance, which is why that figure stops being typed once an account
 * has files.
 */

import * as files from '../db/guarantyFile.repository.js';
import * as accounts from '../db/account.repository.js';
import { requireFields, ValidationError } from '../utils/validation.js';

function positiveInt(value, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new ValidationError(`${label} must be a positive integer.`);
  return n;
}

/** GET /api/v1/accounts/:id/files — the files behind this account's trial balance. */
export async function listFiles(req, res) {
  const accountId = positiveInt(req.params.id, 'Account id');

  const account = await accounts.findById(accountId);
  if (!account) return res.status(404).json({ error: `No account with id ${accountId}.` });

  return res.json({ data: await files.summariseAccount(accountId) });
}

/** POST /api/v1/accounts/:id/files */
export async function createFile(req, res) {
  const accountId = positiveInt(req.params.id, 'Account id');
  const body = req.body ?? {};
  requireFields(body, ['fileNumber']);

  const account = await accounts.findById(accountId);
  if (!account) return res.status(404).json({ error: `No account with id ${accountId}.` });

  try {
    const created = await files.create({ escrowAccountId: accountId, ...body });
    return res.status(201).json({ data: created });
  } catch (err) {
    // 23505 is Postgres' unique-violation code.
    if (err.code === '23505') {
      throw new ValidationError(`File ${body.fileNumber} already exists on this account.`);
    }
    if (err instanceof RangeError) throw new ValidationError(err.message);
    throw err;
  }
}

/** PATCH /api/v1/files/:fileId — edit a balance, rename, close or reopen. */
export async function updateFile(req, res) {
  const id = positiveInt(req.params.fileId, 'File id');

  try {
    const updated = await files.update(id, req.body ?? {});
    if (!updated) return res.status(404).json({ error: `No file with id ${id}.` });
    return res.json({ data: updated });
  } catch (err) {
    if (err instanceof RangeError) throw new ValidationError(err.message);
    throw err;
  }
}

/** DELETE /api/v1/files/:fileId */
export async function deleteFile(req, res) {
  const id = positiveInt(req.params.fileId, 'File id');
  const removed = await files.remove(id);
  if (!removed) return res.status(404).json({ error: `No file with id ${id}.` });
  return res.status(204).end();
}
