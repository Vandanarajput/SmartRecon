CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- SaaS Subscription Plans
CREATE TABLE IF NOT EXISTS subscription_plans (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    monthly_price NUMERIC(10, 2) NOT NULL,
    max_escrow_accounts INT NOT NULL,
    max_reconciliations_per_month INT NOT NULL,
    ai_diagnostics_enabled BOOLEAN DEFAULT TRUE
);

INSERT INTO subscription_plans (id, name, monthly_price, max_escrow_accounts, max_reconciliations_per_month, ai_diagnostics_enabled) VALUES
('STARTER',    'Starter Agency',          299.00,   3,   100,   false),
('GROWTH',     'Growth Title Co.',        799.00,  10,   500,   true),
('ENTERPRISE', 'Enterprise Title Group', 2499.00, 100, 10000,   true)
ON CONFLICT (id) DO NOTHING;

-- Tenants
CREATE TABLE IF NOT EXISTS tenants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    agency_name VARCHAR(255) NOT NULL,
    state_code VARCHAR(2) NOT NULL DEFAULT 'TX',
    kms_key_arn VARCHAR(512) NOT NULL,
    plan_id VARCHAR(50) REFERENCES subscription_plans(id) DEFAULT 'STARTER',
    stripe_customer_id VARCHAR(255),
    stripe_subscription_id VARCHAR(255),
    subscription_status VARCHAR(50) DEFAULT 'ACTIVE',
    custom_subdomain VARCHAR(100) UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Users (email unique per tenant, not globally, so the same person can belong to two agencies)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('ADMIN', 'ESCROW_OFFICER', 'AUDITOR_READONLY')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_email_per_tenant UNIQUE (tenant_id, email)
);

-- Escrow Accounts (account number encrypted at rest via KMS)
CREATE TABLE IF NOT EXISTS escrow_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    account_number_encrypted TEXT NOT NULL,
    bank_name VARCHAR(100) NOT NULL,
    gl_account_id VARCHAR(100) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Escrow Sub-Ledgers (individual guaranty file balances)
CREATE TABLE IF NOT EXISTS escrow_file_ledgers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    escrow_account_id UUID NOT NULL REFERENCES escrow_accounts(id) ON DELETE CASCADE,
    file_number VARCHAR(100) NOT NULL,
    buyer_seller_name VARCHAR(255),
    current_balance NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    last_activity_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_file_per_account UNIQUE (escrow_account_id, file_number)
);

-- Daily 3-Way Reconciliations (formula enforced by GENERATED columns)
CREATE TABLE IF NOT EXISTS daily_reconciliations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    escrow_account_id UUID NOT NULL REFERENCES escrow_accounts(id) ON DELETE CASCADE,
    run_date DATE NOT NULL,
    trial_balance NUMERIC(15, 2) NOT NULL,
    book_balance NUMERIC(15, 2) NOT NULL,
    bank_statement_balance NUMERIC(15, 2) NOT NULL,
    deposits_in_transit NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    outstanding_checks NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    reconciled_bank_balance NUMERIC(15, 2) GENERATED ALWAYS AS
        (bank_statement_balance + deposits_in_transit - outstanding_checks) STORED,
    variance NUMERIC(15, 2) GENERATED ALWAYS AS
        (trial_balance - (bank_statement_balance + deposits_in_transit - outstanding_checks)) STORED,
    status VARCHAR(50) NOT NULL CHECK (status IN ('BALANCED', 'VARIANCE_DETECTED', 'NON_COMPLIANT', 'WARNING', 'RESOLVED')),
    ai_summary TEXT,
    recommended_action TEXT,
    triggered_by VARCHAR(50) NOT NULL DEFAULT 'MANUAL' CHECK (triggered_by IN ('MANUAL', 'DAILY_CRON', 'BACKFILL')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(escrow_account_id, run_date)
);

-- Metered Usage
CREATE TABLE IF NOT EXISTS tenant_usage_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    metric_type VARCHAR(50) NOT NULL,
    billable_units INT NOT NULL DEFAULT 1,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Cryptographically-signed Audit Log
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id),
    action VARCHAR(100) NOT NULL,
    entity_affected VARCHAR(100) NOT NULL,
    payload JSONB,
    signature_digest VARCHAR(256) NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Row-Level Security
ALTER TABLE tenants               ENABLE ROW LEVEL SECURITY;
ALTER TABLE users                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE escrow_accounts       ENABLE ROW LEVEL SECURITY;
ALTER TABLE escrow_file_ledgers   ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_reconciliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_usage_metrics  ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs            ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_users            ON users                 FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);
CREATE POLICY tenant_isolation_accounts         ON escrow_accounts       FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);
CREATE POLICY tenant_isolation_ledgers          ON escrow_file_ledgers   FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);
CREATE POLICY tenant_isolation_reconciliations  ON daily_reconciliations FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);
CREATE POLICY tenant_isolation_metrics          ON tenant_usage_metrics  FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);
CREATE POLICY tenant_isolation_logs             ON audit_logs            FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);

-- Helpful indexes
CREATE INDEX IF NOT EXISTS idx_reconciliations_tenant_date  ON daily_reconciliations(tenant_id, run_date);
CREATE INDEX IF NOT EXISTS idx_reconciliations_status       ON daily_reconciliations(tenant_id, status) WHERE status <> 'BALANCED';
CREATE INDEX IF NOT EXISTS idx_usage_tenant_month           ON tenant_usage_metrics(tenant_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_ledgers_account              ON escrow_file_ledgers(escrow_account_id);
