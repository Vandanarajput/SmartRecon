import React from 'react';
import { formatUSD } from '../utils.js';

/**
 * How the reconciled bank balance was arrived at.
 *
 * Deposits in transit are added because that money is genuinely the agency's even though
 * the bank has not posted it; outstanding cheques are subtracted because that money is
 * already committed even though it has not left. The result is what the regulation calls
 * the actual available cash balance.
 *
 * Where the preparer answered "no", the line reads **None** rather than $0.00, and the
 * references they gave are shown beneath the figure. On a document an examiner reads, an
 * explicit "none confirmed" is a statement; a zero is silence.
 */

function AdjustmentRow({ label, amount, answered, note }) {
  const none = answered === false;

  return (
    <>
      <div className="wr">
        <span>{label}</span>
        <span className="wv">{none ? <em className="none-mark">None</em> : formatUSD(amount)}</span>
      </div>
      {!none && note && <div className="wr-note">{note}</div>}
    </>
  );
}

export default function Worksheet({ balances, notes = {} }) {
  return (
    <section className="box">
      <div className="bt">RECONCILED BANK BALANCE</div>

      <div className="ws">
        <div className="wr">
          <span>Bank statement</span>
          <span className="wv">{formatUSD(balances.bankStatementBalance)}</span>
        </div>

        <AdjustmentRow
          label="+ Deposits in transit"
          amount={balances.depositsInTransit}
          answered={notes.hasDeposits}
          note={notes.depositsNote}
        />

        <AdjustmentRow
          label="− Outstanding cheques"
          amount={balances.outstandingChecks}
          answered={notes.hasChecks}
          note={notes.checksNote}
        />

        <div className="wr tot">
          <span>= Reconciled bank</span>
          <span className="wv">{formatUSD(balances.reconciledBankBalance)}</span>
        </div>
      </div>
    </section>
  );
}
