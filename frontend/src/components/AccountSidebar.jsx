import React from 'react';
import { summarise } from '../utils.js';

/**
 * The escrow accounts an agency holds client money in.
 *
 * Accounts are never removed from this list. A reconciliation belongs to an account and
 * a statement date, so an account that is settled for one period is open again for the
 * next — and an examiner can ask for any period at any time.
 */
export default function AccountSidebar({ accounts, selectedId, view, onOverview, onSelect, onAdd }) {
  return (
    <aside className="side">
      <button
        type="button"
        className={`overview-link ${view === 'overview' ? 'on' : ''}`}
        onClick={onOverview}
      >
        Overview
      </button>

      <div className="side-t">ESCROW ACCOUNTS</div>

      <div className="acct-list">
        {accounts.map((account) => {
          const { line, note, tone } = summarise(account.latest);
          return (
            <button
              key={account.id}
              type="button"
              className={`acct ${view === 'account' && account.id === selectedId ? 'on' : ''}`}
              onClick={() => onSelect(account.id)}
            >
              <span className="acct-h">
                <span className="acct-n">{account.name}</span>
                <span className={`mark m-${tone}`} />
              </span>
              <span className="acct-s">{line}</span>
              <span className={`acct-d ${tone === 'bad' ? 'urgent' : ''}`}>{note}</span>
            </button>
          );
        })}
      </div>

      <div className="side-f">
        <button type="button" className="newbtn" onClick={onAdd}>
          + Add account
        </button>
      </div>
    </aside>
  );
}
