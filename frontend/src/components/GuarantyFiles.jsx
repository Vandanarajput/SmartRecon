import React, { useEffect, useState } from 'react';
import AmountInput from './AmountInput.jsx';
import { formatUSD } from '../utils.js';

/**
 * The client files behind the trial balance.
 *
 * Each row is one client's money held in this escrow account. Their sum *is* the escrow
 * trial balance, which is why that figure is computed here rather than typed.
 *
 * A negative balance is called out loudly. It means more was disbursed against that client
 * than they ever paid in, so the difference came from another client's money in the same
 * account — and it is invisible in the total, which is the entire reason for holding the
 * files individually.
 */

function FileRow({ file, onChange, onClose, onDelete }) {
  const negative = file.balance < 0;
  // Local while typing; the change is sent once, when the field is left.
  const [draft, setDraft] = useState(String(file.balance));

  // Keep in step when the balance changes from anywhere else — a save elsewhere, a reload,
  // switching account. Without this the row would keep showing a stale local value.
  useEffect(() => {
    setDraft(String(file.balance));
  }, [file.balance]);

  return (
    <div className={`file-row ${negative ? 'negative' : ''} ${file.isOpen ? '' : 'closed'}`}>
      <span className="file-no">{file.fileNumber}</span>
      <span className="file-party">{file.partyName || <em>unnamed</em>}</span>

      {file.isOpen ? (
        <AmountInput
          className="amt file-amt"
          value={draft}
          onChange={setDraft}
          onCommit={(next) => {
            const balance = Number(next) || 0;
            if (balance !== file.balance) onChange(file.id, { balance });
          }}
        />
      ) : (
        <span className="amt file-amt muted">{formatUSD(file.balance)}</span>
      )}

      <span className="file-actions">
        {file.isOpen ? (
          <button type="button" className="lnk" onClick={() => onClose(file.id, false)}>
            close
          </button>
        ) : (
          <button type="button" className="lnk" onClick={() => onClose(file.id, true)}>
            reopen
          </button>
        )}
        <button type="button" className="lnk danger" onClick={() => onDelete(file.id)}>
          delete
        </button>
      </span>
    </div>
  );
}

function AddFileRow({ onAdd }) {
  const [fileNumber, setFileNumber] = useState('');
  const [partyName, setPartyName] = useState('');
  const [balance, setBalance] = useState('0');

  const valid = fileNumber.trim().length > 0;

  function submit(event) {
    event.preventDefault();
    if (!valid) return;
    onAdd({ fileNumber: fileNumber.trim(), partyName: partyName.trim(), balance: Number(balance) || 0 });
    setFileNumber('');
    setPartyName('');
    setBalance('0');
  }

  return (
    <form className="file-row add" onSubmit={submit}>
      <input
        className="file-no"
        placeholder="File no."
        maxLength={40}
        value={fileNumber}
        onChange={(event) => setFileNumber(event.target.value)}
      />
      <input
        className="file-party"
        placeholder="Client name"
        maxLength={80}
        value={partyName}
        onChange={(event) => setPartyName(event.target.value)}
      />
      <AmountInput className="amt file-amt" value={balance} onChange={setBalance} />
      <span className="file-actions">
        <button type="submit" className="lnk" disabled={!valid}>
          add
        </button>
      </span>
    </form>
  );
}

export default function GuarantyFiles({ ledger, onAdd, onChange, onClose, onDelete }) {
  const open = ledger.files.filter((file) => file.isOpen);
  const closed = ledger.files.filter((file) => !file.isOpen);
  const negatives = ledger.negativeFiles ?? [];

  return (
    <section className="box">
      <div className="bt">
        <span>CLIENT FILES — THE TRIAL BALANCE IS THEIR SUM</span>
        <span className="count">{open.length} open</span>
      </div>

      {negatives.length > 0 && (
        <div className="violation">
          <strong>
            {negatives.length === 1
              ? 'One file holds a negative balance.'
              : `${negatives.length} files hold negative balances.`}
          </strong>
          <p>
            More has been disbursed against{' '}
            {negatives.map((f) => f.fileNumber).join(', ')} than was ever paid in, so another
            client’s money funded the difference. The trial balance does not show this.
          </p>
        </div>
      )}

      <div className="file-list">
        <div className="file-row head">
          <span className="file-no">FILE</span>
          <span className="file-party">CLIENT</span>
          <span className="file-amt">BALANCE</span>
          <span className="file-actions" />
        </div>

        {open.map((file) => (
          <FileRow key={file.id} file={file} onChange={onChange} onClose={onClose} onDelete={onDelete} />
        ))}

        {open.length === 0 && (
          <div className="file-empty">
            No open files. Add one below, or enter the trial balance by hand in the guided flow.
          </div>
        )}

        <AddFileRow onAdd={onAdd} />

        <div className="file-row total">
          <span className="file-no" />
          <span className="file-party">Escrow trial balance</span>
          <span className="file-amt">{formatUSD(ledger.trialBalance)}</span>
          <span className="file-actions" />
        </div>
      </div>

      {closed.length > 0 && (
        <details className="closed-files">
          <summary>{closed.length} closed {closed.length === 1 ? 'file' : 'files'}</summary>
          {closed.map((file) => (
            <FileRow key={file.id} file={file} onChange={onChange} onClose={onClose} onDelete={onDelete} />
          ))}
        </details>
      )}
    </section>
  );
}
