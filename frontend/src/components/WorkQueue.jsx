import React from 'react';
import { triageAccounts } from '../utils.js';
import { reimbursementDeadline } from '../services/preview.js';

/**
 * What needs doing, in the order it needs doing.
 *
 * The app used to open on whichever account happened to be first, which answers a question
 * nobody asked. The question someone actually opens this with is "what do I have to deal
 * with today", and the answer is ordered by urgency.
 *
 * Deliberately not a dashboard of charts. Every row here is something to act on and leads
 * somewhere when clicked. A graph of accounts by bank would look impressive and tell nobody
 * to do anything.
 *
 * The 45-day clock is the reason this screen exists. It is the most time-critical thing in
 * the product — a shortage must be repaid within 45 days of the statement date — and until
 * now it was only visible by clicking into an account that happened to have one.
 */

function Row({ entry, onOpen, tone = '', trailing }) {
  const { account, summary } = entry;

  return (
    <button type="button" className={`queue-row ${tone}`} onClick={() => onOpen(account.id)}>
      <span className="queue-acct">{account.name}</span>
      <span className="queue-what">{summary ?? 'No reconciliation yet'}</span>
      <span className="queue-trail">{trailing}</span>
      <span className="queue-go" aria-hidden="true">→</span>
    </button>
  );
}

function Group({ title, count, children }) {
  if (!count) return null;
  return (
    <section className="queue-group">
      <div className="queue-head">
        <span>{title}</span>
        <span className="queue-count">{count}</span>
      </div>
      {children}
    </section>
  );
}

export default function WorkQueue({ accounts, onOpen }) {
  const { dueSoon, attention, notStarted, complete } = triageAccounts(
    accounts,
    reimbursementDeadline
  );

  const outstanding = dueSoon.length + attention.length + notStarted.length;
  const soonest = dueSoon[0]?.deadline ?? null;

  return (
    <div className="queue">
      <header className="queue-top">
        <h2>
          {outstanding === 0
            ? 'Everything is reconciled.'
            : `${outstanding} of ${accounts.length} accounts need attention.`}
        </h2>
        <p className="queue-sub">
          {outstanding === 0
            ? 'No open findings and no deadlines running.'
            : 'Ordered by urgency. A shortage must be repaid within 45 days of the statement date.'}
        </p>
      </header>

      <div className="stats">
        <div className="stat">
          <span className="stat-n">{accounts.length}</span>
          <span className="stat-l">escrow accounts</span>
        </div>
        <div className={`stat ${outstanding ? 'bad' : 'good'}`}>
          <span className="stat-n">{outstanding}</span>
          <span className="stat-l">need attention</span>
        </div>
        <div className={`stat ${soonest ? 'warn' : ''}`}>
          <span className="stat-n">{soonest ? `${soonest.days}d` : '—'}</span>
          <span className="stat-l">nearest deadline</span>
        </div>
      </div>

      <Group title="DUE SOONEST" count={dueSoon.length}>
        {dueSoon.map((entry) => (
          <Row
            key={entry.account.id}
            entry={entry}
            onOpen={onOpen}
            tone="urgent"
            trailing={
              <span className={`days ${entry.deadline.days <= 14 ? 'close' : ''}`}>
                {entry.deadline.overdue
                  ? 'overdue'
                  : `${entry.deadline.days} days to repay`}
              </span>
            }
          />
        ))}
      </Group>

      <Group title="NEEDS ATTENTION" count={attention.length}>
        {attention.map((entry) => (
          <Row
            key={entry.account.id}
            entry={entry}
            onOpen={onOpen}
            tone={entry.latest.status === 'NON_COMPLIANT' ? 'urgent' : 'warn'}
            trailing={<span className="stamp">{entry.latest.runDate}</span>}
          />
        ))}
      </Group>

      <Group title="NOT YET RECONCILED" count={notStarted.length}>
        {notStarted.map((entry) => (
          <Row key={entry.account.id} entry={entry} onOpen={onOpen} trailing={<span className="stamp">—</span>} />
        ))}
      </Group>

      <Group title="COMPLETE" count={complete.length}>
        {complete.map((entry) => (
          <Row
            key={entry.account.id}
            entry={{ ...entry, summary: 'All three balances agree' }}
            onOpen={onOpen}
            tone="done"
            trailing={<span className="stamp">{entry.latest.runDate}</span>}
          />
        ))}
      </Group>
    </div>
  );
}
