require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');

const BAI2Parser = require('./bai2Parser');
const KMSSecurityEngine = require('./kmsSecurity');
const { runReconciliation } = require('./reconciliationEngine');
const { diagnoseVariance } = require('./aiDiagnostics');
const TenantService = require('./tenantService');
const AuthService = require('./authService');
const { saasTenantMiddleware } = require('./tenantMiddleware');

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

const upload = multer({ limits: { fileSize: 25 * 1024 * 1024 } });

app.get('/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

app.post('/api/v1/saas/signup', async (req, res) => {
  try {
    const result = await TenantService.provisionTenant(req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    console.error('[Signup] failed:', err.message);
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

app.post('/api/v1/auth/login', async (req, res) => {
  try {
    const result = await AuthService.login(req.body);
    res.json({ success: true, data: result });
  } catch (err) {
    const status = err.statusCode || 500;
    const body = { error: err.message };
    if (err.subdomains) body.subdomains = err.subdomains;
    res.status(status).json(body);
  }
});

app.post('/api/v1/reconcile/run', saasTenantMiddleware, async (req, res) => {
  const {
    escrow_account_id,
    run_date,
    trial_balance,
    book_balance,
    bank_statement_balance,
    deposits_in_transit,
    outstanding_checks,
    sub_ledger_balances
  } = req.body;

  if (!escrow_account_id || !run_date) {
    return res.status(400).json({ error: 'escrow_account_id and run_date are required.' });
  }

  const tenantId = req.user.tenant_id;

  try {
    const quota = await TenantService.verifyUsageQuotas(req.dbClient, tenantId);

    const tenantRes = await req.dbClient.query('SELECT state_code FROM tenants WHERE id = $1', [tenantId]);
    const stateCode = tenantRes.rows[0]?.state_code;

    const engine = runReconciliation({
      inputs: {
        trialBalance: trial_balance,
        bankStatementBalance: bank_statement_balance,
        depositsInTransit: deposits_in_transit,
        outstandingChecks: outstanding_checks
      },
      stateCode,
      subLedgerBalances: sub_ledger_balances || []
    });

    const ai = await diagnoseVariance({
      trialBalance: trial_balance,
      bookBalance: book_balance,
      reconciledBankBalance: engine.reconciledBankBalance,
      variance: engine.variance,
      hint: engine.hint,
      stateRules: engine.rules
    });

    const inserted = await req.dbClient.query(
      `INSERT INTO daily_reconciliations
         (tenant_id, escrow_account_id, run_date, trial_balance, book_balance,
          bank_statement_balance, deposits_in_transit, outstanding_checks,
          status, ai_summary, recommended_action, triggered_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'MANUAL')
       ON CONFLICT (escrow_account_id, run_date) DO UPDATE
         SET status = EXCLUDED.status,
             ai_summary = EXCLUDED.ai_summary,
             recommended_action = EXCLUDED.recommended_action
       RETURNING *`,
      [
        tenantId, escrow_account_id, run_date,
        trial_balance, book_balance, bank_statement_balance,
        deposits_in_transit || 0, outstanding_checks || 0,
        engine.status, ai.summary, ai.recommendedAction
      ]
    );

    await TenantService.recordUsage(req.dbClient, tenantId, 'RECONCILIATION_RUN');

    const sig = KMSSecurityEngine.generateAuditSignature(
      tenantId, 'RECONCILIATION_RUN', { variance: engine.variance }, process.env.JWT_SECRET
    );
    await req.dbClient.query(
      `INSERT INTO audit_logs (tenant_id, user_id, action, entity_affected, payload, signature_digest)
       VALUES ($1,$2,'RECONCILIATION_RUN','daily_reconciliations',$3,$4)`,
      [tenantId, req.user.id, JSON.stringify({ variance: engine.variance, ts: sig.timestamp }), sig.digest]
    );

    res.json({
      reconciliation: inserted.rows[0],
      stateRules: engine.rules,
      compliance: engine.compliance,
      quota
    });
  } catch (err) {
    console.error('[Reconcile] failed:', err);
    const status = err.statusCode || 500;
    res.status(status).json({ error: err.message });
  }
});

app.post('/api/v1/ingest/bai2', saasTenantMiddleware, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file provided.' });
  try {
    const parsed = BAI2Parser.parse(req.file.buffer);
    await TenantService.recordUsage(req.dbClient, req.user.tenant_id, 'BAI2_INGEST', parsed.accounts.length || 1);
    res.json({ success: true, parsed });
  } catch (err) {
    console.error('[Ingest] failed:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/v1/reconciliations/recent', saasTenantMiddleware, async (req, res) => {
  try {
    const result = await req.dbClient.query(
      `SELECT id, escrow_account_id, run_date, trial_balance, bank_statement_balance,
              reconciled_bank_balance, variance, status, ai_summary, recommended_action,
              triggered_by, created_at
       FROM daily_reconciliations
       ORDER BY run_date DESC, created_at DESC
       LIMIT 50`
    );
    res.json({ rows: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.use((err, _req, res, _next) => {
  console.error('[Unhandled]', err);
  res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`SmartRecon API listening on :${port}`));
}

module.exports = app;
