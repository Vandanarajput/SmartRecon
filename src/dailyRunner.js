const { Pool } = require('pg');
const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');

const { runReconciliation } = require('./reconciliationEngine');
const { diagnoseVariance } = require('./aiDiagnostics');
const KMSSecurityEngine = require('./kmsSecurity');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const ses = new SESClient({ region: process.env.AWS_REGION || 'us-east-1' });

const ALERT_FROM = process.env.ALERT_FROM_ADDRESS || 'alerts@smartrecon.local';
const DASHBOARD_URL = process.env.DASHBOARD_URL || 'https://app.smartrecon.local';

module.exports.handler = async (event = {}) => {
  const runDate = event.runDate || new Date().toISOString().slice(0, 10);
  const startedAt = Date.now();

  const tenants = await pool.query(
    `SELECT id, agency_name, state_code
       FROM tenants
      WHERE subscription_status = 'ACTIVE'
      ORDER BY created_at`
  );

  const results = [];
  for (const tenant of tenants.rows) {
    try {
      const tenantOutcome = await processTenant(tenant, runDate);
      results.push({ tenant_id: tenant.id, ...tenantOutcome });
    } catch (err) {
      console.error(`[Daily] Tenant ${tenant.id} failed:`, err);
      results.push({ tenant_id: tenant.id, error: err.message });
    }
  }

  const summary = {
    runDate,
    tenantsProcessed: results.length,
    durationMs: Date.now() - startedAt,
    results
  };
  console.log('[Daily] Complete', JSON.stringify(summary));
  return summary;
};

async function processTenant(tenant, runDate) {
  const client = await pool.connect();
  const accountResults = [];
  const alerts = [];

  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenant.id]);

    const accounts = await client.query(
      `SELECT id, bank_name, gl_account_id
         FROM escrow_accounts
        WHERE is_active = TRUE`
    );

    for (const acct of accounts.rows) {
      try {
        const outcome = await reconcileAccount(client, tenant, acct, runDate);
        accountResults.push({ account_id: acct.id, ...outcome });
        if (outcome.alertable) alerts.push({ account: acct, outcome });
      } catch (err) {
        console.error(`[Daily] Account ${acct.id} failed:`, err);
        accountResults.push({ account_id: acct.id, error: err.message });
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  for (const alert of alerts) {
    try {
      await sendVarianceAlert(tenant, alert.account, alert.outcome, runDate);
    } catch (err) {
      console.error(`[Daily] SES alert failed for tenant ${tenant.id}:`, err.message);
    }
  }

  return { accounts: accountResults.length, alerts: alerts.length, details: accountResults };
}

async function reconcileAccount(client, tenant, account, runDate) {
  const existing = await client.query(
    `SELECT id FROM daily_reconciliations
      WHERE escrow_account_id = $1 AND run_date = $2`,
    [account.id, runDate]
  );
  if (existing.rowCount > 0) {
    return { status: 'SKIPPED_ALREADY_RUN', alertable: false };
  }

  const trialRes = await client.query(
    `SELECT COALESCE(SUM(current_balance), 0)::numeric AS trial
       FROM escrow_file_ledgers
      WHERE escrow_account_id = $1`,
    [account.id]
  );
  const trialBalance = Number(trialRes.rows[0].trial);

  const ledgerRes = await client.query(
    `SELECT file_number, current_balance
       FROM escrow_file_ledgers
      WHERE escrow_account_id = $1`,
    [account.id]
  );
  const subLedgerBalances = ledgerRes.rows.map((r) => ({
    fileNumber: r.file_number,
    balance: Number(r.current_balance)
  }));

  const priorRes = await client.query(
    `SELECT bank_statement_balance, deposits_in_transit, outstanding_checks
       FROM daily_reconciliations
      WHERE escrow_account_id = $1
      ORDER BY run_date DESC
      LIMIT 1`,
    [account.id]
  );

  if (priorRes.rowCount === 0) {
    return {
      status: 'SKIPPED_NO_BASELINE',
      alertable: false,
      note: 'No prior bank statement on record. Run manual reconciliation to seed baseline.'
    };
  }

  const bank = priorRes.rows[0];
  const bankStatementBalance = Number(bank.bank_statement_balance);
  const depositsInTransit = Number(bank.deposits_in_transit);
  const outstandingChecks = Number(bank.outstanding_checks);

  const engine = runReconciliation({
    inputs: {
      trialBalance,
      bankStatementBalance,
      depositsInTransit,
      outstandingChecks
    },
    stateCode: tenant.state_code,
    subLedgerBalances
  });

  const ai = await diagnoseVariance({
    trialBalance,
    bookBalance: trialBalance,
    reconciledBankBalance: engine.reconciledBankBalance,
    variance: engine.variance,
    hint: engine.hint,
    stateRules: engine.rules
  });

  const insertRes = await client.query(
    `INSERT INTO daily_reconciliations
       (tenant_id, escrow_account_id, run_date, trial_balance, book_balance,
        bank_statement_balance, deposits_in_transit, outstanding_checks,
        status, ai_summary, recommended_action, triggered_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'DAILY_CRON')
     ON CONFLICT (escrow_account_id, run_date) DO NOTHING
     RETURNING id, variance, status`,
    [
      tenant.id, account.id, runDate,
      trialBalance, trialBalance,
      bankStatementBalance, depositsInTransit, outstandingChecks,
      engine.status, ai.summary, ai.recommendedAction
    ]
  );

  if (insertRes.rowCount === 0) {
    return { status: 'SKIPPED_ALREADY_RUN', alertable: false };
  }

  await client.query(
    `INSERT INTO tenant_usage_metrics (tenant_id, metric_type, billable_units)
     VALUES ($1, 'RECONCILIATION_RUN', 1)`,
    [tenant.id]
  );

  const sig = KMSSecurityEngine.generateAuditSignature(
    tenant.id, 'DAILY_RECONCILIATION',
    { account: account.id, variance: engine.variance, status: engine.status },
    process.env.JWT_SECRET
  );
  await client.query(
    `INSERT INTO audit_logs (tenant_id, action, entity_affected, payload, signature_digest)
     VALUES ($1, 'DAILY_RECONCILIATION', 'daily_reconciliations', $2, $3)`,
    [tenant.id, JSON.stringify({ account: account.id, variance: engine.variance, ts: sig.timestamp }), sig.digest]
  );

  const alertable = engine.status === 'VARIANCE_DETECTED' || engine.status === 'NON_COMPLIANT';
  return {
    status: engine.status,
    variance: engine.variance,
    ai_summary: ai.summary,
    recommended_action: ai.recommendedAction,
    alertable
  };
}

async function sendVarianceAlert(tenant, account, outcome, runDate) {
  const client = await pool.connect();
  let adminEmail;
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenant.id]);
    const res = await client.query(
      `SELECT email FROM users WHERE role = 'ADMIN' ORDER BY created_at LIMIT 1`
    );
    adminEmail = res.rows[0]?.email;
    await client.query('COMMIT');
  } finally {
    client.release();
  }
  if (!adminEmail) {
    console.warn(`[Daily] No ADMIN user for tenant ${tenant.id}; skipping alert`);
    return;
  }

  const subject = `[SmartRecon] ${outcome.status} on ${runDate} \u2014 ${tenant.agency_name}`;
  const bodyText = [
    `SmartRecon detected a reconciliation issue.`,
    ``,
    `Tenant:   ${tenant.agency_name}`,
    `Account:  ${account.bank_name} / GL ${account.gl_account_id}`,
    `Date:     ${runDate}`,
    `Status:   ${outcome.status}`,
    `Variance: $${outcome.variance}`,
    ``,
    `AI summary: ${outcome.ai_summary}`,
    `Recommended action: ${outcome.recommended_action}`,
    ``,
    `Dashboard: ${DASHBOARD_URL}`
  ].join('\n');

  await ses.send(new SendEmailCommand({
    Source: ALERT_FROM,
    Destination: { ToAddresses: [adminEmail] },
    Message: {
      Subject: { Data: subject, Charset: 'UTF-8' },
      Body: { Text: { Data: bodyText, Charset: 'UTF-8' } }
    }
  }));
}
