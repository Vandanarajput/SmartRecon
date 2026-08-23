import React from 'react';
import AmountInput from './AmountInput.jsx';
import { formatPlain } from '../utils.js';

/**
 * The five figures, all editable at once.
 *
 * This is what the guided flow hands off to. Correcting a mistyped figure must never mean
 * starting the whole reconciliation again, so every value stays editable after the fact
 * and the result recalculates as you type.
 *
 * The last two rows carry their yes/no answer, because that answer is what the affidavit
 * asserts — "no cheques were outstanding" is a claim the preparer makes, not an absence of
 * data. Answering no zeroes the amount and hides the fields there is nothing to put in.
 */

const FIELDS = [
  {
    group: 1,
    title: 'Escrow trial balance',
    rows: [{ key: 'trialBalance', label: 'Total of open guaranty files' }],
  },
  {
    group: 2,
    title: 'Book balance',
    rows: [{ key: 'bookBalance', label: 'Receipts less disbursements' }],
  },
  {
    group: 3,
    title: 'Reconciled bank balance',
    rows: [
      { key: 'bankStatementBalance', label: 'Bank statement balance' },
      {
        key: 'depositsInTransit',
        label: '+ Deposits in transit',
        indent: true,
        answerKey: 'hasDeposits',
        noteKey: 'depositsNote',
        notePlaceholder: 'Which deposits? e.g. DEP-4471, DEP-4472',
      },
      {
        key: 'outstandingChecks',
        label: '− Outstanding cheques',
        indent: true,
        answerKey: 'hasChecks',
        noteKey: 'checksNote',
        notePlaceholder: 'Which cheques? e.g. 1055, 1056, 1057',
      },
    ],
  },
];

function YesNo({ value, onChange }) {
  return (
    <span className="mini-choice">
      <button
        type="button"
        className={value === true ? 'on' : ''}
        onClick={() => onChange(true)}
      >
        Yes
      </button>
      <button
        type="button"
        className={value === false ? 'on' : ''}
        onClick={() => onChange(false)}
      >
        No
      </button>
    </span>
  );
}

export default function FiguresForm({ values, notes, onChange, onNoteChange, onAnswer, onReenter, trialIsComputed, children }) {
  return (
    <section className="box">
      <div className="bt">
        <span>FIGURES — CLICK ANY VALUE TO CHANGE</span>
        <button type="button" className="lnk" onClick={onReenter}>
          re-enter step by step
        </button>
      </div>

      {FIELDS.map(({ group, title, rows }) => (
        <div className="fgrp" key={group}>
          <div className="fh">
            <span className="fn">{group}</span>
            {title}
          </div>

          {rows.map(({ key, label, indent, answerKey, noteKey, notePlaceholder }) => {
            const answered = answerKey ? notes[answerKey] : null;
            const showAmount = !answerKey || answered === true;

            // The trial balance is the sum of the client files above. A figure that can be
            // typed can be typed wrongly, so once files exist it is shown, not asked for.
            if (key === 'trialBalance' && trialIsComputed) {
              return (
                <div className="fr" key={key}>
                  <span>
                    {label}
                    <em className="from-files">summed from client files</em>
                  </span>
                  <span className="amt computed">{formatPlain(values[key])}</span>
                </div>
              );
            }

            return (
              <React.Fragment key={key}>
                <div className={`fr ${indent ? 'ind' : ''}`}>
                  <span>{label}</span>

                  <span className="fr-right">
                    {answerKey && (
                      <YesNo value={answered} onChange={(next) => onAnswer(answerKey, next)} />
                    )}
                    {showAmount ? (
                      <AmountInput value={values[key]} onChange={(next) => onChange(key, next)} />
                    ) : (
                      <span className="amt none">None</span>
                    )}
                  </span>
                </div>

                {noteKey && showAmount && (
                  <input
                    className="note"
                    type="text"
                    maxLength={200}
                    placeholder={notePlaceholder}
                    value={notes[noteKey] ?? ''}
                    onChange={(event) => onNoteChange(noteKey, event.target.value)}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      ))}

      <div className="actions">{children}</div>
    </section>
  );
}
