import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AccountSidebar from '../components/AccountSidebar.jsx';
import AddAccountDialog from '../components/AddAccountDialog.jsx';
import GuidedEntry from '../components/GuidedEntry.jsx';
import RunningRail from '../components/RunningRail.jsx';
import FiguresForm from '../components/FiguresForm.jsx';
import Worksheet from '../components/Worksheet.jsx';
import ComparisonGrid from '../components/ComparisonGrid.jsx';
import FindingPanel from '../components/FindingPanel.jsx';
import GuarantyFiles from '../components/GuarantyFiles.jsx';
import WorkQueue from '../components/WorkQueue.jsx';
import FirstRun from '../components/FirstRun.jsx';
import {
  addFile,
  createAccount,
  deleteFile,
  listAccounts,
  listFiles,
  saveReconciliation,
  updateFile,
} from '../services/api.js';
import { previewReconciliation, reimbursementDeadline } from '../services/preview.js';
import { STATUS_META, STEPS, parseAmount, today } from '../utils.js';

/**
 * The reconciliation screen.
 *
 * Two modes over one account list:
 *
 *   guided — one figure at a time, with a rail that assembles the reconciliation as you go
 *   review — every figure editable at once, alongside the stored result
 *
 * An account with no reconciliation opens in guided; one that already has figures opens
 * straight into review. Finishing the guided flow lands in review rather than on a
 * dead-end summary, so correcting a mistyped figure never means starting over.
 *
 * Figures are held as the raw text the user typed, not as numbers. Parsing on every
 * keystroke and formatting the result back into the field makes the field impossible to
 * type in — the caret jumps and a decimal point can never be entered. Text goes in, and
 * parsing happens only where a number is actually needed: the preview and the API call.
 */

const EMPTY_DRAFT = {
  trialBalance: null,
  bookBalance: null,
  bankStatementBalance: null,
  depositsInTransit: null,
  outstandingChecks: null,
};

// hasDeposits / hasChecks are the yes/no answers to steps 4 and 5. null means unanswered,
// which is different from false — false is a claim the preparer made.
const EMPTY_NOTES = { depositsNote: '', checksNote: '', hasDeposits: null, hasChecks: null };

/** Pull the five figures out of a stored reconciliation, as text. */
function draftFrom(latest) {
  if (!latest) return { ...EMPTY_DRAFT };
  const b = latest.balances;
  return {
    trialBalance: String(b.trialBalance),
    bookBalance: String(b.bookBalance),
    bankStatementBalance: String(b.bankStatementBalance),
    depositsInTransit: String(b.depositsInTransit),
    outstandingChecks: String(b.outstandingChecks),
  };
}

function notesFrom(latest) {
  return latest?.notes ? { ...EMPTY_NOTES, ...latest.notes } : { ...EMPTY_NOTES };
}

export default function ReconciliationPage() {
  const [accounts, setAccounts] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [mode, setMode] = useState('guided');
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [notes, setNotes] = useState(EMPTY_NOTES);
  const [runDate, setRunDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [ledger, setLedger] = useState(null);
  // The app opens on the overview rather than on whichever account happens to be first.
  const [view, setView] = useState('overview');

  const account = accounts.find((a) => a.id === selectedId) ?? null;

  /** Point the screen at one account and load its stored figures. */
  const open = useCallback((target) => {
    setSelectedId(target.id);
    setDraft(draftFrom(target.latest));
    setNotes(notesFrom(target.latest));
    setRunDate(target.latest?.runDate ?? today());
    setMode(target.latest ? 'review' : 'guided');
    setStep(0);
  }, []);

  /** Load the account list, and open whichever account the caller asks for. */
  const load = useCallback(
    async (openId) => {
      try {
        const rows = await listAccounts();
        setAccounts(rows);
        const target = rows.find((a) => a.id === openId) ?? rows[0];
        if (target) open(target);
        if (openId) setView('account');
      } catch (err) {
        setError(err.message);
      } finally {
        setLoaded(true);
      }
    },
    [open]
  );

  useEffect(() => {
    load();
  }, [load]);

  /** The client files behind this account's trial balance. */
  const loadLedger = useCallback(async (accountId) => {
    if (!accountId) return null;
    try {
      const next = await listFiles(accountId);
      setLedger(next);
      return next;
    } catch (err) {
      setError(err.message);
      return null;
    }
  }, []);

  useEffect(() => {
    loadLedger(selectedId);
  }, [selectedId, loadLedger]);

  // Once an account has files, the trial balance is their sum and is not typed. Keeping the
  // draft in step means the preview, the worksheet and the comparison all agree with the
  // figure the server will compute when it saves.
  const computedTrial = ledger && ledger.openFileCount > 0 ? String(ledger.trialBalance) : null;

  useEffect(() => {
    if (computedTrial === null) return;
    setDraft((current) =>
      current.trialBalance === computedTrial ? current : { ...current, trialBalance: computedTrial }
    );
  }, [computedTrial]);

  /** Preview is local and instant; the stored result is authoritative. */
  const preview = useMemo(
    () => previewReconciliation(draft, ledger?.files ?? []),
    [draft, ledger]
  );
  const deadline = useMemo(() => reimbursementDeadline(runDate), [runDate]);

  function selectAccount(id) {
    const next = accounts.find((a) => a.id === id);
    if (!next) return;
    open(next);
    setView('account');
    setError(null);
    setNotice(null);
  }

  function updateField(key, text) {
    setDraft((current) => ({ ...current, [key]: text }));
    setNotice(null);
  }

  function updateNote(key, value) {
    setNotes((current) => ({ ...current, [key]: value }));
    setNotice(null);
  }

  /** Answering no to steps 4 or 5 zeroes the amount and drops the references with it. */
  function answerYesNo(answerKey, value) {
    const step = STEPS.find((s) => s.answerKey === answerKey);
    setNotes((current) => ({
      ...current,
      [answerKey]: value,
      ...(value === false && step ? { [step.noteKey]: '' } : {}),
    }));
    if (value === false && step) setDraft((current) => ({ ...current, [step.key]: '0' }));
    setNotice(null);
  }

  function advance() {
    if (step === STEPS.length - 1) setMode('review');
    else setStep(step + 1);
  }

  function skipToReview() {
    setDraft((current) => {
      const filled = { ...current };
      for (const { key } of STEPS) if (filled[key] === null || filled[key] === '') filled[key] = '0';
      return filled;
    });
    setMode('review');
  }

  /** Restore the figures to whatever was last stored for this account. */
  function reset() {
    if (!account) return;
    setDraft(draftFrom(account.latest));
    setNotes(notesFrom(account.latest));
    setNotice(account.latest ? 'Figures restored to the last saved values.' : 'Figures cleared.');
  }

  async function save() {
    if (!account) return;
    setSaving(true);
    setError(null);

    try {
      await saveReconciliation({
        escrowAccountId: account.id,
        runDate,
        ...(computedTrial === null ? { trialBalance: parseAmount(draft.trialBalance) } : {}),
        bookBalance: parseAmount(draft.bookBalance),
        bankStatementBalance: parseAmount(draft.bankStatementBalance),
        depositsInTransit: parseAmount(draft.depositsInTransit),
        outstandingChecks: parseAmount(draft.outstandingChecks),
        depositsNote: notes.depositsNote,
        checksNote: notes.checksNote,
        hasDeposits: notes.hasDeposits === true,
        hasChecks: notes.hasChecks === true,
      });
      await load(account.id);
      setMode('review');
      setNotice('Reconciliation saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  /** Any change to a file changes the trial balance, so the ledger is always reloaded. */
  async function mutateFiles(action) {
    setError(null);
    try {
      await action();
      await loadLedger(selectedId);
    } catch (err) {
      setError(err.message);
    }
  }

  async function addAccount(payload) {
    const created = await createAccount(payload);
    setAdding(false);
    await load(created.id);
    setNotice(`${created.name} added. Enter its figures to reconcile it.`);
  }

  const meta = STATUS_META[preview.status] ?? { label: preview.status, tone: 'amber' };

  // The stored diagnosis is the server's wording. While figures are being edited it may no
  // longer match what is on screen, so it is only shown when the two agree.
  const stored = account?.latest ?? null;
  const diagnosis =
    stored && stored.status === preview.status
      ? stored.diagnosis
      : {
          headline: 'Not yet saved',
          detail:
            'The figures on screen have not been stored. Save the reconciliation to record the finding and its explanation.',
          possibleCauses: [],
          recommendedAction: '',
          isShortage: false,
        };

  const pips = mode === 'review' ? STEPS.length : step;

  return (
    <>
      <header className="top">
        <div className="brand">
          SmartRecon{' '}
          <span>
            ·{' '}
            {view === 'overview'
              ? 'overview'
              : mode === 'review'
                ? 'review'
                : 'entering figures'}
          </span>
        </div>
        <div className="pips">
          {view === 'account' &&
            STEPS.map((s, i) => (
              <span key={s.key} className={`pip ${i < pips ? 'done' : i === pips ? 'now' : ''}`} />
            ))}
          {view === 'account' && <span className={`pip ${mode === 'review' ? 'now' : ''}`} />}
        </div>
        <div className="org">ACME TITLE COMPANY</div>
      </header>

      <div className={`shell ${accounts.length === 0 ? 'solo' : ''}`}>
        {accounts.length > 0 && (
          <AccountSidebar
            accounts={accounts}
            selectedId={selectedId}
            view={view}
            onOverview={() => {
              setView('overview');
              setNotice(null);
            }}
            onSelect={selectAccount}
            onAdd={() => setAdding(true)}
          />
        )}

        <main className="main">
          {error && <div className="banner err">{error}</div>}
          {notice && <div className="banner ok">{notice}</div>}

          {loaded && accounts.length === 0 && <FirstRun onAdd={() => setAdding(true)} />}

          {!loaded && !error && <div className="empty">Loading accounts…</div>}

          {loaded && accounts.length > 0 && view === 'overview' && (
            <WorkQueue accounts={accounts} onOpen={selectAccount} />
          )}

          {view === 'account' && account && mode === 'guided' && (
            <div className="guided">
              <GuidedEntry
                step={step}
                draft={draft}
                notes={notes}
                ledger={ledger}
                onChange={updateField}
                onNoteChange={updateNote}
                onBack={() => setStep(Math.max(step - 1, 0))}
                onNext={advance}
                onSkip={skipToReview}
              />
              <RunningRail values={draft} />
            </div>
          )}

          {view === 'account' && account && mode === 'review' && (
            <div className="review">
              <div className="rh">
                <div>
                  <h2>{account.name}</h2>
                  <div className="sub">
                    Statement {runDate} · {account.bankName} · Acme Title Company
                  </div>
                </div>
                <span className={`pill pl-${meta.tone}`}>{meta.label}</span>
              </div>

              <div className="cols">
                <div>
                  {ledger && (
                    <GuarantyFiles
                      ledger={ledger}
                      onAdd={(input) => mutateFiles(() => addFile(selectedId, input))}
                      onChange={(id, patch) => mutateFiles(() => updateFile(id, patch))}
                      onClose={(id, isOpen) => mutateFiles(() => updateFile(id, { isOpen }))}
                      onDelete={(id) => mutateFiles(() => deleteFile(id))}
                    />
                  )}

                  <FiguresForm
                    values={draft}
                    notes={notes}
                    onChange={updateField}
                    onNoteChange={updateNote}
                    onAnswer={answerYesNo}
                    trialIsComputed={computedTrial !== null}
                    onReenter={() => {
                      setMode('guided');
                      setStep(0);
                    }}
                  >
                    <button type="button" className="btn pri" onClick={save} disabled={saving}>
                      {saving ? 'Saving…' : 'Save reconciliation'}
                    </button>
                    <button type="button" className="btn" disabled title="Not built yet">
                      Import BAI2
                    </button>
                    <button type="button" className="btn" onClick={reset}>
                      Reset
                    </button>
                  </FiguresForm>

                  <label className="datebox">
                    <span>Statement date</span>
                    <input
                      type="date"
                      value={runDate}
                      onChange={(event) => setRunDate(event.target.value)}
                    />
                    <small>The 45-day reimbursement window runs from this date.</small>
                  </label>
                </div>

                <div>
                  <Worksheet balances={preview.balances} notes={notes} />
                  <ComparisonGrid comparisons={preview.comparisons} />
                  <FindingPanel
                    status={preview.status}
                    diagnosis={diagnosis}
                    deadline={deadline}
                  />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {adding && <AddAccountDialog onCancel={() => setAdding(false)} onCreate={addAccount} />}
    </>
  );
}
