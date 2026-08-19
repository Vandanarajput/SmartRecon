import React, { useEffect, useState, useCallback } from 'react';
import AuthPanel from './AuthPanel.jsx';
import ThemeToggle from './ThemeToggle.jsx';

const STATES = [
  { code: 'TX', label: 'Texas (TDI Rule P-27)' },
  { code: 'CA', label: 'California (DFPI \u00a7 12413.5)' },
  { code: 'FL', label: 'Florida (FLOIR Rule 69O-186.008)' },
  { code: 'DEFAULT', label: 'ALTA Best Practices' }
];

const DEFAULT_INPUTS = {
  escrow_account_id: '00000000-0000-0000-0000-000000000001',
  trialBalance: 1425800.5,
  bookBalance: 1425800.5,
  bankStatement: 1438300.5,
  depositsInTransit: 0,
  outstandingChecks: 25000
};

function money(n) {
  const v = Number(n || 0);
  return v.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}
function today() {
  return new Date().toISOString().slice(0, 10);
}

const DEMO_RECENT = [
  { id: 'd1', escrow_account_id: 'aaaaaaaa-0001', run_date: today(), trial_balance: 1425800.5, reconciled_bank_balance: 1425800.5, variance: 0,       status: 'BALANCED',           triggered_by: 'DAILY_CRON' },
  { id: 'd2', escrow_account_id: 'aaaaaaaa-0002', run_date: today(), trial_balance: 892300.0,  reconciled_bank_balance: 879800.0,  variance: 12500.0, status: 'VARIANCE_DETECTED',  triggered_by: 'DAILY_CRON' },
  { id: 'd3', escrow_account_id: 'aaaaaaaa-0003', run_date: today(), trial_balance: 2100000.0, reconciled_bank_balance: 2100000.0, variance: 0,       status: 'NON_COMPLIANT',      triggered_by: 'MANUAL' }
];

const STATUS_LABEL = {
  BALANCED:           { icon: '\u2713', text: 'Balanced',            help: 'All three balances match. No action needed.' },
  VARIANCE_DETECTED:  { icon: '\u26A0', text: 'Off balance',         help: 'Books and bank do not match. Investigate before the 45-day reimbursement window closes.' },
  NON_COMPLIANT:      { icon: '\u2716', text: 'Rule violation',      help: 'A sub-ledger has a negative balance (not allowed under state rules).' },
  WARNING:            { icon: '\u26A1', text: 'Warning',             help: 'Something unusual. Review carefully.' },
  RESOLVED:           { icon: '\u2713', text: 'Resolved',            help: 'A previous variance was corrected.' }
};

function statusClass(s) {
  if (s === 'BALANCED' || s === 'RESOLVED') return 'status balanced';
  if (s === 'NON_COMPLIANT') return 'status non-compliant';
  return 'status variance';
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('saas_token') || '');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('saas_user') || 'null'); }
    catch { return null; }
  });
  const [state, setState] = useState('TX');
  const [inputs, setInputs] = useState(DEFAULT_INPUTS);
  const [runDate, setRunDate] = useState(today());
  const [result, setResult] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showHelp, setShowHelp] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const reconciled =
    Number(inputs.bankStatement) +
    Number(inputs.depositsInTransit) -
    Number(inputs.outstandingChecks);
  const previewVariance = Number((Number(inputs.trialBalance) - reconciled).toFixed(2));
  const previewBalanced = previewVariance === 0;

  const isDemo = token === 'demo';

  const authHeaders = useCallback(() => (
    token ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } : { 'Content-Type': 'application/json' }
  ), [token]);

  const handleAuth = (newToken, newUser) => {
    setToken(newToken);
    setUser(newUser || null);
    localStorage.setItem('saas_token', newToken);
    if (newUser) localStorage.setItem('saas_user', JSON.stringify(newUser));
  };

  const logout = () => {
    setToken(''); setUser(null); setResult(null); setRecent([]);
    localStorage.removeItem('saas_token');
    localStorage.removeItem('saas_user');
  };

  const loadRecent = useCallback(async () => {
    if (!token) return;
    if (isDemo) { setRecent(DEMO_RECENT); return; }
    try {
      const res = await fetch('/api/v1/reconciliations/recent', { headers: authHeaders() });
      if (!res.ok) throw new Error(`Recent list failed (${res.status})`);
      const json = await res.json();
      setRecent(json.rows || []);
    } catch (e) { console.error(e); }
  }, [token, isDemo, authHeaders]);

  useEffect(() => { loadRecent(); }, [loadRecent]);

  const handleRun = async () => {
    setLoading(true); setError(null);
    try {
      if (isDemo) {
        await new Promise((r) => setTimeout(r, 400));
        const status = previewBalanced ? 'BALANCED' : 'VARIANCE_DETECTED';
        const demoResult = {
          reconciliation: {
            trial_balance: Number(inputs.trialBalance),
            reconciled_bank_balance: reconciled,
            variance: previewVariance,
            status,
            ai_summary: previewBalanced
              ? 'All three balances match. Nothing to investigate.'
              : `Your books say ${money(inputs.trialBalance)} but the bank reconciles to ${money(reconciled)}. That is ${money(Math.abs(previewVariance))} ${previewVariance > 0 ? 'short' : 'over'}. Common causes: an uncleared deposit, a bank fee that was not booked, or a wire that landed in the wrong account.`,
            recommended_action: previewBalanced
              ? 'No action required.'
              : 'Check outstanding wires and recent bank fees. If unresolved within 45 days, state rules require you to reimburse from operating funds.'
          },
          stateRules: {
            stateName: STATES.find((s) => s.code === state)?.label || 'ALTA',
            statuteReference: state,
            regulatoryBody: 'Regulator (demo)'
          }
        };
        setResult(demoResult);
        setRecent([{
          id: `demo-${Date.now()}`,
          escrow_account_id: inputs.escrow_account_id,
          run_date: runDate,
          trial_balance: demoResult.reconciliation.trial_balance,
          reconciled_bank_balance: demoResult.reconciliation.reconciled_bank_balance,
          variance: demoResult.reconciliation.variance,
          status,
          triggered_by: 'MANUAL'
        }, ...recent]);
        return;
      }

      const res = await fetch('/api/v1/reconcile/run', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          escrow_account_id: inputs.escrow_account_id,
          run_date: runDate,
          trial_balance: Number(inputs.trialBalance),
          book_balance: Number(inputs.bookBalance),
          bank_statement_balance: Number(inputs.bankStatement),
          deposits_in_transit: Number(inputs.depositsInTransit),
          outstanding_checks: Number(inputs.outstandingChecks)
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
      setResult(json);
      loadRecent();
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  if (!token) return <AuthPanel onAuth={handleAuth} />;

  const currentStatus = previewBalanced ? 'BALANCED' : 'VARIANCE_DETECTED';
  const statusMeta = STATUS_LABEL[currentStatus];

  return (
    <div className="app">
      <div className="app-header">
        <div>
          <h1>SmartRecon</h1>
          <div className="subtitle">3-Way Escrow Reconciliation</div>
        </div>
        <div className="token-bar">
          {isDemo && <span className="demo-badge">DEMO</span>}
          <span className="dot on" />
          <span style={{ color: 'var(--text)', fontSize: 13 }}>
            {user?.email} {user?.role && <span style={{ color: 'var(--text-dim)' }}>&middot; {user.role}</span>}
          </span>
          <ThemeToggle />
          <button onClick={logout} className="ghost-btn">{isDemo ? 'Exit demo' : 'Sign out'}</button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      {showHelp && (
        <div className="help-panel">
          <div className="help-head">
            <h3>What is a 3-way reconciliation?</h3>
            <button className="ghost-btn small" onClick={() => setShowHelp(false)}>Hide</button>
          </div>
          <div className="help-steps">
            <div className="help-step">
              <div className="help-num">1</div>
              <div>
                <strong>You give us three numbers</strong>
                <p>What your books say, what your ledger says, and what the bank statement says.</p>
              </div>
            </div>
            <div className="help-step">
              <div className="help-num">2</div>
              <div>
                <strong>We do the math</strong>
                <p>Bank statement + deposits in transit &minus; outstanding checks. That is your "reconciled bank."</p>
              </div>
            </div>
            <div className="help-step">
              <div className="help-num">3</div>
              <div>
                <strong>We tell you the answer</strong>
                <p>If your books equal the reconciled bank, you are balanced. If not, Claude AI explains the likely cause.</p>
              </div>
            </div>
          </div>
        </div>
      )}
      {!showHelp && (
        <button className="ghost-btn small" onClick={() => setShowHelp(true)}>Show explainer</button>
      )}

      <div className="grid cols-2 section-gap">
        <div className="panel">
          <h3>Step 1 &middot; Numbers from your books</h3>
          <p className="panel-hint">These come from your internal accounting system.</p>

          <label className="field">
            <span>Jurisdiction</span>
            <select value={state} onChange={(e) => setState(e.target.value)}>
              {STATES.map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
            </select>
            <small>Sets which state's affidavit rules apply.</small>
          </label>

          <label className="field">
            <span>Trial balance</span>
            <input type="number" step="0.01" value={inputs.trialBalance}
              onChange={(e) => setInputs({ ...inputs, trialBalance: e.target.value })} />
            <small>Sum of every open guaranty file's balance.</small>
          </label>

          <label className="field">
            <span>Book balance</span>
            <input type="number" step="0.01" value={inputs.bookBalance}
              onChange={(e) => setInputs({ ...inputs, bookBalance: e.target.value })} />
            <small>Running total from your receipts and disbursements journal.</small>
          </label>

          <h3 className="section-gap-sm">Step 2 &middot; Numbers from your bank</h3>
          <p className="panel-hint">These come from the bank statement.</p>

          <label className="field">
            <span>Bank statement balance</span>
            <input type="number" step="0.01" value={inputs.bankStatement}
              onChange={(e) => setInputs({ ...inputs, bankStatement: e.target.value })} />
            <small>The ending balance printed on this month's statement.</small>
          </label>

          <label className="field">
            <span>Deposits in transit</span>
            <input type="number" step="0.01" value={inputs.depositsInTransit}
              onChange={(e) => setInputs({ ...inputs, depositsInTransit: e.target.value })} />
            <small>Money you deposited but the bank has not shown yet.</small>
          </label>

          <label className="field">
            <span>Outstanding checks</span>
            <input type="number" step="0.01" value={inputs.outstandingChecks}
              onChange={(e) => setInputs({ ...inputs, outstandingChecks: e.target.value })} />
            <small>Checks you wrote that have not cleared yet.</small>
          </label>

          {showAdvanced && (
            <>
              <label className="field">
                <span>Escrow account ID</span>
                <input value={inputs.escrow_account_id}
                  onChange={(e) => setInputs({ ...inputs, escrow_account_id: e.target.value })} />
              </label>
              <label className="field">
                <span>Run date</span>
                <input type="date" value={runDate} onChange={(e) => setRunDate(e.target.value)} />
              </label>
            </>
          )}
          <button className="link-btn small" onClick={() => setShowAdvanced(!showAdvanced)}>
            {showAdvanced ? 'Hide' : 'Show'} advanced fields
          </button>
        </div>

        <div className="panel">
          <h3>Step 3 &middot; What we would tell you</h3>
          <p className="panel-hint">Updates live as you type. Nothing is saved until you click Execute.</p>

          <div className={`status-hero ${previewBalanced ? 'good' : 'bad'}`}>
            <div className="status-icon">{statusMeta.icon}</div>
            <div>
              <div className="status-title">{statusMeta.text}</div>
              <div className="status-sub">
                {previewBalanced
                  ? 'All three balances agree.'
                  : `Off by ${money(Math.abs(previewVariance))}${previewVariance > 0 ? ' (bank is short)' : ' (bank is over)'}`}
              </div>
            </div>
          </div>

          <div className="calc-grid">
            <div className="calc-row"><span>Bank statement</span><span>{money(inputs.bankStatement)}</span></div>
            <div className="calc-row"><span>+ Deposits in transit</span><span>{money(inputs.depositsInTransit)}</span></div>
            <div className="calc-row"><span>&minus; Outstanding checks</span><span>{money(inputs.outstandingChecks)}</span></div>
            <div className="calc-row total"><span>= Reconciled bank</span><span>{money(reconciled)}</span></div>
            <div className="calc-row"><span>Your trial balance</span><span>{money(inputs.trialBalance)}</span></div>
            <div className={`calc-row total ${previewBalanced ? 'good' : 'bad'}`}>
              <span>Variance (trial &minus; reconciled)</span>
              <span>{money(previewVariance)}</span>
            </div>
          </div>

          <button className="primary block section-gap-sm" onClick={handleRun} disabled={loading}>
            {loading ? 'Running...' : 'Execute reconciliation'}
          </button>
          <p className="panel-hint center">
            This saves the result and, if off balance, asks Claude AI for a root-cause explanation.
          </p>
        </div>
      </div>

      {result && (
        <div className="panel section-gap">
          <div className="result-head">
            <h3>Saved result</h3>
            <span className={statusClass(result.reconciliation.status)}>{result.reconciliation.status}</span>
          </div>
          <div className="grid cols-3">
            <div><h4>Your books</h4><p className="big">{money(result.reconciliation.trial_balance)}</p></div>
            <div><h4>Reconciled bank</h4><p className="big">{money(result.reconciliation.reconciled_bank_balance)}</p></div>
            <div>
              <h4>Variance</h4>
              <p className={`big ${Number(result.reconciliation.variance) === 0 ? 'number-good' : 'number-bad'}`}>{money(result.reconciliation.variance)}</p>
            </div>
          </div>
          <div className="ai-box">
            <h4>AI diagnosis</h4>
            <p>{result.reconciliation.ai_summary}</p>
            <h4>What to do next</h4>
            <p>{result.reconciliation.recommended_action}</p>
          </div>
          {result.stateRules && (
            <p className="panel-hint">
              Judged under <strong>{result.stateRules.stateName}</strong>
              {result.stateRules.regulatoryBody ? ` \u2014 ${result.stateRules.regulatoryBody}` : ''}
            </p>
          )}
        </div>
      )}

      <div className="panel section-gap">
        <h3>Recent runs {isDemo && <span className="demo-badge" style={{ marginLeft: 8 }}>SAMPLE DATA</span>}</h3>
        {recent.length === 0 ? (
          <div style={{ color: 'var(--text-dim)' }}>No reconciliations yet. Click Execute above to create one.</div>
        ) : (
          <table className="recent">
            <thead>
              <tr>
                <th>Date</th>
                <th>Your books</th>
                <th>Reconciled bank</th>
                <th>Variance</th>
                <th>Status</th>
                <th>Triggered by</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((r) => {
                const meta = STATUS_LABEL[r.status] || { text: r.status };
                return (
                  <tr key={r.id}>
                    <td>{r.run_date?.slice(0, 10)}</td>
                    <td>{money(r.trial_balance)}</td>
                    <td>{money(r.reconciled_bank_balance)}</td>
                    <td className={Number(r.variance) === 0 ? 'number-good' : 'number-bad'}>{money(r.variance)}</td>
                    <td><span className={statusClass(r.status)} title={meta.help}>{meta.text}</span></td>
                    <td style={{ color: 'var(--text-dim)' }}>
                      {r.triggered_by === 'DAILY_CRON' ? 'Automatic (daily)' : r.triggered_by === 'MANUAL' ? 'You clicked Execute' : r.triggered_by}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
