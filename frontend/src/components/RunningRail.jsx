import React from 'react';
import { formatUSD, parseAmount } from '../utils.js';

/**
 * The reconciliation assembling itself as figures are entered.
 *
 * The live checks are the point: the moment components 1 and 2 are both present the rail
 * says whether they agree, because an internal disagreement makes the bank comparison
 * meaningless and the person entering the figures should know immediately.
 */

function Row({ label, value }) {
  const entered = value !== null && value !== undefined;
  return (
    <div className={`rrow ${entered ? '' : 'pend'}`}>
      <span>{label}</span>
      <span className="v">{entered ? formatUSD(value) : '—'}</span>
    </div>
  );
}

function Check({ shown, agree, text }) {
  if (!shown) return null;
  return <div className={`mini show ${agree ? 'ok' : 'no'}`}>{text}</div>;
}

export default function RunningRail({ values }) {
  // Figures arrive as raw text; null means the step has not been answered yet.
  const num = (key) => (values[key] === null || values[key] === '' ? null : parseAmount(values[key]));

  const trialBalance = num('trialBalance');
  const bookBalance = num('bookBalance');
  const bankStatementBalance = num('bankStatementBalance');
  const depositsInTransit = num('depositsInTransit');
  const outstandingChecks = num('outstandingChecks');

  const bankReady =
    bankStatementBalance !== null && depositsInTransit !== null && outstandingChecks !== null;
  const reconciled = bankReady
    ? bankStatementBalance + depositsInTransit - outstandingChecks
    : null;

  const internalReady = trialBalance !== null && bookBalance !== null;
  const internalDiff = internalReady ? trialBalance - bookBalance : 0;

  const bankComparable = trialBalance !== null && reconciled !== null;
  const bankDiff = bankComparable ? trialBalance - reconciled : 0;

  return (
    <aside className="rail">
      <div className="rail-t">RUNNING RECONCILIATION</div>

      <div className="grp">
        <div className="glabel">
          <span className={`gnum ${trialBalance !== null ? 'on' : ''}`}>1</span>Trial balance
        </div>
        <Row label="Open guaranty files" value={trialBalance} />
      </div>

      <div className="grp">
        <div className="glabel">
          <span className={`gnum ${bookBalance !== null ? 'on' : ''}`}>2</span>Book balance
        </div>
        <Row label="Receipts less disbursements" value={bookBalance} />
        <Check
          shown={internalReady}
          agree={internalDiff === 0}
          text={internalDiff === 0 ? '1 and 2 agree' : `1 and 2 differ by ${formatUSD(Math.abs(internalDiff))}`}
        />
      </div>

      <div className="grp">
        <div className="glabel">
          <span className={`gnum ${bankReady ? 'on' : ''}`}>3</span>Reconciled bank
        </div>
        <Row label="Statement balance" value={bankStatementBalance} />
        <Row label="+ Deposits in transit" value={depositsInTransit} />
        <Row label="− Outstanding cheques" value={outstandingChecks} />
        <div className={`rrow sum ${reconciled === null ? 'pend' : ''}`}>
          <span>Reconciled bank</span>
          <span className="v">{reconciled === null ? '—' : formatUSD(reconciled)}</span>
        </div>
        <Check
          shown={bankComparable}
          agree={bankDiff === 0}
          text={
            bankDiff === 0
              ? 'agrees with your books'
              : `${bankDiff > 0 ? 'bank short by' : 'bank over by'} ${formatUSD(Math.abs(bankDiff))}`
          }
        />
      </div>
    </aside>
  );
}
