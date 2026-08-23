import React, { useEffect, useRef } from 'react';
import { STEPS, formatUSD, sanitiseNumeric } from '../utils.js';

/**
 * One figure at a time.
 *
 * Deliberately not a form of five boxes. Each component of a reconciliation comes from a
 * different place and carries its own rules, and asking for them one at a time leaves room
 * to say where each should come from.
 *
 * Steps 1 to 3 are amounts. The field holds raw text rather than a formatted number, so
 * typing behaves normally and a decimal point can actually be entered; letters are stripped
 * as they are typed, because on those three steps there is nothing a letter could mean.
 *
 * Steps 4 and 5 are **yes/no questions** — "anything deposited but not yet posted?" — and
 * are answered as such. A recorded "no" is a stronger statement than a field left at zero:
 * it says the preparer checked and found none, which is what the affidavit needs to assert.
 * Answering yes reveals the amount and a field for the references behind it.
 */
export default function GuidedEntry({ step, draft, notes, ledger, onChange, onNoteChange, onBack, onNext, onSkip }) {
  const inputRef = useRef(null);
  const config = STEPS[step];
  const isLast = step === STEPS.length - 1;

  const isYesNo = Boolean(config.answerKey);
  const answered = isYesNo ? notes[config.answerKey] : null;

  // Step 1 asks what the open files total. Once the files are in the system there is
  // nothing to ask — the answer is shown, and the question becomes a confirmation.
  const computed = config.key === 'trialBalance' && ledger && ledger.openFileCount > 0;

  // Select on arrival, not merely focus. A step revisited already holds its previous
  // answer, and typing into a focused-but-unselected field appends to it — so "90000"
  // followed by a corrected "120000" silently becomes 90000120000.
  useEffect(() => {
    if (computed) return;
    if (isYesNo && answered !== true) return;
    const field = inputRef.current;
    if (!field) return;
    field.focus();
    field.select();
  }, [step, isYesNo, answered, computed]);

  /** Answering no zeroes the amount and clears the references — there are none to record. */
  function answer(value) {
    onNoteChange(config.answerKey, value);
    if (value === false) {
      onChange(config.key, '0');
      onNoteChange(config.noteKey, '');
    } else if (draft[config.key] === '0' || draft[config.key] === null) {
      onChange(config.key, '');
    }
  }

  const showAmount = !computed && (!isYesNo || answered === true);

  return (
    <div className="stage">
      <div className="qcard">
        <div className="tag">
          <i />
          <span>{config.source}</span>
        </div>

        <h2 className="q">{computed ? 'Your open files total this.' : config.question}</h2>
        <p className="lead">{computed ? config.lead : config.lead}</p>

        {computed && (
          <div className="computed-answer">
            <div className="computed-figure">{formatUSD(ledger.trialBalance)}</div>
            <div className="computed-from">
              summed from {ledger.openFileCount} open client{' '}
              {ledger.openFileCount === 1 ? 'file' : 'files'} — nothing to type
            </div>
            {ledger.negativeFiles?.length > 0 && (
              <div className="computed-warn">
                {ledger.negativeFiles.length === 1 ? 'One file holds' : `${ledger.negativeFiles.length} files hold`}{' '}
                a negative balance: {ledger.negativeFiles.map((f) => f.fileNumber).join(', ')}
              </div>
            )}
          </div>
        )}

        {isYesNo && (
          <div className="choice">
            <button
              type="button"
              className={`choice-btn ${answered === true ? 'on' : ''}`}
              onClick={() => answer(true)}
            >
              Yes
            </button>
            <button
              type="button"
              className={`choice-btn ${answered === false ? 'on' : ''}`}
              onClick={() => answer(false)}
            >
              No
            </button>
          </div>
        )}

        {isYesNo && answered === false && <p className="answered-no">{config.noAnswer}</p>}

        {showAmount && (
          <>
            {isYesNo && <div className="sublabel">{config.amountLabel}</div>}

            <div className="entry">
              <span className="cur">$</span>
              <input
                ref={inputRef}
                className="big"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={draft[config.key] ?? ''}
                onChange={(event) => onChange(config.key, sanitiseNumeric(event.target.value))}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') onNext();
                }}
              />
            </div>

            <div className="help">{config.help}</div>

            {config.noteKey && (
              <label className="notefield">
                <span>{config.noteLabel}</span>
                <input
                  type="text"
                  maxLength={200}
                  placeholder={config.notePlaceholder}
                  value={notes[config.noteKey] ?? ''}
                  onChange={(event) => onNoteChange(config.noteKey, event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') onNext();
                  }}
                />
              </label>
            )}
          </>
        )}

        <div className="nav">
          <button type="button" className="btn" onClick={onBack} disabled={step === 0}>
            Back
          </button>
          <button
            type="button"
            className="btn pri"
            onClick={onNext}
            disabled={isYesNo && answered === null}
          >
            {isLast ? 'Review' : 'Continue'}
            {!isLast && <span className="kbd">enter</span>}
          </button>
          <button type="button" className="btn skip" onClick={onSkip}>
            Skip to review
          </button>
        </div>
      </div>
    </div>
  );
}
