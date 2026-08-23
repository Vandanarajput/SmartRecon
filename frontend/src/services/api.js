/**
 * Backend API client.
 *
 * The single place in the frontend that knows about URLs, HTTP verbs and response
 * shapes. Components call these functions and receive plain data, so a change to the API
 * surface is a change to this file alone.
 *
 * Paths are relative because the dev server proxies /api to the backend.
 */

const BASE = '/api/v1';

/** Unwrap a response, turning a non-2xx into an Error carrying the server's message. */
async function handle(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error ?? `Request failed with status ${response.status}`);
  }
  return payload.data;
}

/** Every active escrow account, each with its latest reconciliation. */
export async function listAccounts() {
  return handle(await fetch(`${BASE}/accounts`));
}

/** Create an escrow account. */
export async function createAccount(input) {
  return handle(
    await fetch(`${BASE}/accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
  );
}

/** One account's reconciliation history, newest first. */
export async function listHistory(accountId) {
  return handle(await fetch(`${BASE}/accounts/${accountId}/reconciliations`));
}

/** The client files behind one account's trial balance. */
export async function listFiles(accountId) {
  return handle(await fetch(`${BASE}/accounts/${accountId}/files`));
}

/** Add a client file. */
export async function addFile(accountId, input) {
  return handle(
    await fetch(`${BASE}/accounts/${accountId}/files`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
  );
}

/** Edit a client file — balance, name, or open/closed. */
export async function updateFile(fileId, input) {
  return handle(
    await fetch(`${BASE}/files/${fileId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
  );
}

/** Remove a client file. */
export async function deleteFile(fileId) {
  const response = await fetch(`${BASE}/files/${fileId}`, { method: 'DELETE' });
  if (!response.ok && response.status !== 204) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error ?? `Request failed with status ${response.status}`);
  }
}

/** Run a reconciliation and store it. Re-running the same date updates in place. */
export async function saveReconciliation(input) {
  return handle(
    await fetch(`${BASE}/reconciliations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
  );
}
