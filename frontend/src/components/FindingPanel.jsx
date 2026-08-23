import React from 'react';
import { STATUS_META } from '../utils.js';

/**
 * What the difference means, and what to do about it.
 *
 * The causes are not generic advice. The direction of a mismatch narrows what can have
 * produced it — a bank balance below the books points at unrecorded charges or a
 * misdirected disbursement, above them at commingled operating funds — and the backend
 * returns the set that applies.
 */
export default function FindingPanel({ status, diagnosis, deadline }) {
  const tone = STATUS_META[status]?.tone ?? 'amber';

  return (
    <section className="box">
      <div className="bt">FINDING</div>

      <div className={`vd ${tone}`}>
        <div className="vh">{diagnosis.headline}</div>
        <p className="vp">{diagnosis.detail}</p>
      </div>

      {diagnosis.possibleCauses.length > 0 && (
        <div className="causes">
          {diagnosis.possibleCauses.map((cause, index) => (
            <div className="cz" key={cause}>
              <span className="n">{String(index + 1).padStart(2, '0')}</span>
              <span>{cause}</span>
            </div>
          ))}
        </div>
      )}

      {diagnosis.isShortage && deadline && (
        <div className="dl">
          <span aria-hidden="true">⏱</span>
          <span>
            Reimburse by <b>{deadline.due}</b> — 45 days from the statement date.{' '}
            <b>{deadline.days} days</b> remaining.
          </span>
        </div>
      )}

      <div className="actions">
        <button type="button" className="btn" disabled title="Not built yet">
          Export affidavit
        </button>
      </div>
    </section>
  );
}
