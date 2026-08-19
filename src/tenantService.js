const { Pool } = require('pg');
const stripeLib = require('stripe');
const { hashPassword, issueToken } = require('./authService');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY is not configured');
  return stripeLib(key);
}

class TenantService {
  static async provisionTenant({ agencyName, stateCode, adminEmail, password, planId }) {
    if (!agencyName || !adminEmail || !password) {
      throw new Error('agencyName, adminEmail, and password are required');
    }

    const sanitizedSubdomain = agencyName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
    if (!sanitizedSubdomain) throw new Error('agencyName must contain alphanumerics');

    const passwordHash = await hashPassword(password);

    const stripe = getStripe();
    const stripeCustomer = await stripe.customers.create({ email: adminEmail, name: agencyName });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const tenantRes = await client.query(
        `INSERT INTO tenants (agency_name, state_code, kms_key_arn, plan_id, stripe_customer_id, custom_subdomain)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [agencyName, (stateCode || 'TX').toUpperCase(), process.env.KMS_KEY_ARN, planId || 'STARTER', stripeCustomer.id, sanitizedSubdomain]
      );
      const tenantId = tenantRes.rows[0].id;

      const userRes = await client.query(
        `INSERT INTO users (tenant_id, email, password_hash, role)
         VALUES ($1, $2, $3, 'ADMIN')
         RETURNING id, email, role, tenant_id`,
        [tenantId, adminEmail.toLowerCase(), passwordHash]
      );

      await client.query('COMMIT');

      const token = issueToken(userRes.rows[0]);
      return {
        tenantId,
        subdomain: sanitizedSubdomain,
        stripeCustomerId: stripeCustomer.id,
        token,
        user: userRes.rows[0]
      };
    } catch (err) {
      await client.query('ROLLBACK');
      try {
        await stripe.customers.del(stripeCustomer.id);
      } catch (rollbackErr) {
        console.error('[Tenant] Stripe rollback failed:', rollbackErr.message);
      }
      throw err;
    } finally {
      client.release();
    }
  }

  static async verifyUsageQuotas(dbClient, tenantId) {
    const res = await dbClient.query(
      `SELECT t.plan_id,
              sp.max_reconciliations_per_month,
              COUNT(m.id)::int AS usage
       FROM tenants t
       JOIN subscription_plans sp ON t.plan_id = sp.id
       LEFT JOIN tenant_usage_metrics m
              ON t.id = m.tenant_id
             AND m.metric_type = 'RECONCILIATION_RUN'
             AND m.timestamp >= date_trunc('month', CURRENT_TIMESTAMP)
       WHERE t.id = $1
       GROUP BY t.plan_id, sp.max_reconciliations_per_month`,
      [tenantId]
    );
    const row = res.rows[0];
    if (!row) throw new Error(`Tenant ${tenantId} not found`);
    if (row.usage >= row.max_reconciliations_per_month) {
      const err = new Error(`SaaS plan quota reached for tier ${row.plan_id} (${row.usage}/${row.max_reconciliations_per_month}). Please upgrade.`);
      err.code = 'QUOTA_EXCEEDED';
      err.statusCode = 402;
      throw err;
    }
    return { used: row.usage, limit: row.max_reconciliations_per_month, plan: row.plan_id };
  }

  static async recordUsage(dbClient, tenantId, metricType = 'RECONCILIATION_RUN', units = 1) {
    await dbClient.query(
      `INSERT INTO tenant_usage_metrics (tenant_id, metric_type, billable_units) VALUES ($1, $2, $3)`,
      [tenantId, metricType, units]
    );
  }
}

module.exports = TenantService;
