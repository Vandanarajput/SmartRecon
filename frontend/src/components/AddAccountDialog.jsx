import React, { useEffect, useRef, useState } from 'react';

/**
 * Create an escrow account.
 *
 * Only the last four digits of the account number are asked for, and the dialog says why
 * rather than just warning against the alternative. The application has no use for the full
 * number; four digits are enough to tell one account from another and worthless to anyone
 * who reaches the database. Not collecting it is simpler than protecting it.
 *
 * Every label states what it wants in plain words — "last 4 digits of the account number",
 * not "last four digits", which never says of what.
 */
export default function AddAccountDialog({ onCancel, onCreate }) {
  const [bankName, setBankName] = useState('');
  const [masked, setMasked] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const firstRef = useRef(null);

  useEffect(() => {
    firstRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onCancel();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const bank = bankName.trim();
  const tail = masked.replace(/\D/g, '').slice(-4);
  const name = bank && tail ? `${bank} ****${tail}` : '';
  const valid = Boolean(bank) && tail.length === 4;

  async function submit(event) {
    event.preventDefault();
    if (!valid || busy) return;

    setBusy(true);
    setError(null);
    try {
      await onCreate({ name, bankName: bank.toUpperCase(), accountMasked: `****${tail}` });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="scrim" onMouseDown={onCancel}>
      <form className="dialog" onMouseDown={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3>Add an escrow account</h3>
        <p className="dialog-lead">
          A bank account where you hold clients&rsquo; money until their closing. Most agencies
          have more than one.
        </p>

        {error && <div className="banner err">{error}</div>}

        <label className="field">
          <span>Which bank is it with?</span>
          <input
            ref={firstRef}
            value={bankName}
            maxLength={40}
            placeholder="Chase"
            onChange={(event) => setBankName(event.target.value)}
          />
        </label>

        <label className="field">
          <span>Last 4 digits of the account number</span>
          <input
            value={masked}
            inputMode="numeric"
            maxLength={4}
            placeholder="7098"
            onChange={(event) => setMasked(event.target.value.replace(/\D/g, ''))}
          />
          <small>
            Just these four — enough to tell your accounts apart, and useless to anyone else.
            SmartRecon never needs the full number, so it never asks for one.
          </small>
        </label>

        <div className={`preview-name ${name ? 'ready' : ''}`}>
          <span className="preview-label">In your account list it will show as</span>
          <span className="preview-value">{name || 'Chase ****7098'}</span>
        </div>

        <div className="actions">
          <button type="submit" className="btn pri" disabled={!valid || busy}>
            {busy ? 'Adding…' : 'Add account'}
          </button>
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
