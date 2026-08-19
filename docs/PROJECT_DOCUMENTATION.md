# SmartRecon — Project Documentation

**Version:** 1.0.0-dev
**Last updated:** 2026-08-12
**Sprint window:** 10 working days
**Delivery target:** Production-ready multi-tenant SaaS

---

## Table of contents

1. [Executive summary](#1-executive-summary)
2. [Problem statement](#2-problem-statement)
3. [Solution](#3-solution)
4. [Use cases](#4-use-cases)
5. [System architecture](#5-system-architecture)
6. [Technology stack](#6-technology-stack)
7. [Project structure](#7-project-structure)
8. [What's been built (completed work)](#8-whats-been-built-completed-work)
9. [What's pending](#9-whats-pending)
10. [API reference](#10-api-reference)
11. [Database schema](#11-database-schema)
12. [Configuration](#12-configuration)
13. [How to run](#13-how-to-run)
14. [Testing strategy](#14-testing-strategy)
15. [Security model](#15-security-model)
16. [Compliance coverage](#16-compliance-coverage)
17. [Pricing / business model](#17-pricing--business-model)
18. [Frequently asked questions](#18-frequently-asked-questions)

---

## 1. Executive summary

SmartRecon is a **multi-tenant SaaS platform** that automates **daily 3-way escrow reconciliation** for title insurance agencies, escrow firms, and underwriters. It ingests bank statement files (BAI2 format), performs deterministic 3-way balance calculations, enforces state-specific statutory rules (TX / CA / FL / ALTA), and uses **Claude AI** to explain any variance in plain English.

**Key differentiators**
- **Daily** reconciliation, not monthly (regulator minimum)
- **AI-driven variance root-cause diagnostics** via Claude 3.5 Sonnet
- **PostgreSQL Row-Level Security** for unbreakable multi-tenant isolation
- **Cryptographically signed audit logs** (HMAC-SHA256)
- **Field-level encryption** of sensitive escrow account numbers via AWS KMS

---

## 2. Problem statement

State insurance regulators require title agencies to perform monthly 3-way reconciliations proving that:

```
Trial balance = Book balance = Reconciled bank balance
```

Failure to reconcile within the statutory window (typically 45 days for shortage reimbursement) can result in fines, license suspension, or referral to the state attorney general.

**Current pain**
- Most agencies do this manually in Excel — 1 to 3 days per month per account
- Errors compound over 30 days before discovery
- 45-day reimbursement window shrinks as detection slips
- No AI or automated diagnostics — humans must manually investigate variances
- No cross-jurisdictional support baked in

**Regulatory scope**
- Texas TDI Rule P-27
- California DFPI § 12413.5
- Florida FLOIR Rule 69O-186.008
- ALTA Best Practices Pillar 2 (default)

---

## 3. Solution

SmartRecon collapses the monthly reconciliation slog into a daily automated check.

**How it works — 6 steps**

1. Bank drops a BAI2 statement file into an S3 bucket (or user uploads it)
2. Lambda parser extracts account balances and transactions
3. Every night at 06:00 UTC, EventBridge triggers the daily runner
4. The runner iterates every active tenant × every active escrow account
5. It computes the 3-way variance server-side (via PostgreSQL `GENERATED` columns)
6. If off balance, it calls Claude AI for a root-cause explanation and emails the tenant admin via AWS SES

**End-to-end latency:** ~15 minutes per tenant, fully autonomous.

---

## 4. Use cases

### Use case 1 — Solo title agency (Starter tier)
**Persona:** small-town title company, 3 escrow accounts, 1 escrow officer, 1 admin.
**Value:** eliminates the manual monthly slog. Escrow officer arrives Monday morning to a green "balanced" dashboard, sends the affidavit to the underwriter, moves on.

### Use case 2 — Growing agency with a compliance officer (Growth tier)
**Persona:** regional title firm, 10 accounts, dedicated compliance officer.
**Value:** compliance officer gets daily proof-of-balance for every account, generates the monthly TDI affidavit with one click, receives an SES email the instant any variance appears.

### Use case 3 — Multi-state enterprise (Enterprise tier)
**Persona:** national underwriter, 100 escrow accounts, operations in TX + CA + FL.
**Value:** jurisdiction-specific rules applied per account, one dashboard for all agencies under the umbrella, RLS ensures branch A cannot see branch B, single Stripe billing at the enterprise level.

### Use case 4 — Auditor / regulator handoff
**Persona:** external CPA or state examiner.
**Value:** AUDITOR_READONLY role sees full history + cryptographically signed audit trail without any write access. Signatures prove logs were not tampered with post-hoc.

### Use case 5 — Fraud detection early-warning
**Persona:** agency owner suspecting internal theft.
**Value:** daily reconciliation surfaces a shortage within 24 hours instead of 30 days. AI diagnostic notes if the pattern looks like unauthorized withdrawals versus a legitimate operational cause. Owner can act immediately.

---

## 5. System architecture

```
                                  [ React SPA Frontend ]
                                            |
                                            v
                                 [ CloudFront WAF / CDN ]
                                            |
                                            v
                             [ AWS API Gateway (HTTP) ]
                                            |
         +----------------------------------+----------------------------------+
         |                                  |                                  |
         v                                  v                                  v
[ Tenant Auth Middleware ]     [ Core Business Logic ]         [ BAI2 S3 Worker Lambda ]
 (JWT + PostgreSQL RLS)          (State Rules + Claude AI)      (S3-triggered ingest)
         |                                  |                                  |
         |             [ Daily Runner Lambda (EventBridge cron 06:00 UTC) ]     |
         |                                  |                                  |
         +----------------------------------+----------------------------------+
                                            |
                                            v
                       [ AWS Aurora Serverless v2 (PostgreSQL) ]
                       [   AWS KMS Encrypted Vault                ]
                       [   AWS SES (variance alert emails)        ]
```

**Data flow — reconciliation request**

1. User signs in → frontend gets JWT
2. User submits balances → JWT verified → middleware opens PG transaction and sets `app.current_tenant_id`
3. Business logic runs 3-way math via `reconciliationEngine.js`
4. If variance != 0 → `aiDiagnostics.js` calls Claude API
5. Row inserted into `daily_reconciliations` with `ON CONFLICT DO UPDATE`
6. Usage metric recorded, audit log signed and inserted
7. Response returned to frontend

---

## 6. Technology stack

| Layer | Technology |
|---|---|
| Frontend framework | React 18 + Vite |
| Frontend hosting | AWS CloudFront + S3 |
| API framework | Node.js 18 + Express |
| API hosting | AWS Lambda (via serverless-http) |
| Gateway | AWS API Gateway (HTTP API) |
| Database | AWS Aurora Serverless v2 (PostgreSQL 15+) |
| Tenant isolation | PostgreSQL Row-Level Security |
| Encryption | AWS KMS (envelope) |
| Object storage | AWS S3 (BAI2 file drops) |
| Scheduling | AWS EventBridge (cron) |
| Email delivery | AWS SES |
| Auth | Custom (bcryptjs + jsonwebtoken) |
| AI | Anthropic Claude 3.5 Sonnet (`claude-3-5-sonnet-20241022`) |
| Billing | Stripe |
| IaC | Serverless Framework v3 |

---

## 7. Project structure

```
smartrecon-platform/
├── README.md
├── PHASES.md                       # 6-phase sprint plan
├── package.json                    # backend deps + scripts
├── serverless.yml                  # AWS Lambda + API Gateway + S3 + KMS + cron
├── schema.sql                      # PostgreSQL schema + RLS policies + seed
├── .env.example                    # required env vars template
├── src/
│   ├── lambda.js                   # serverless-http wrapper
│   ├── server.js                   # Express app (routes)
│   ├── tenantMiddleware.js         # JWT verify + RLS session setup
│   ├── authService.js              # login, password hashing, JWT issue
│   ├── tenantService.js            # signup, Stripe customer, quotas
│   ├── reconciliationEngine.js     # 3-way math (cent-precision)
│   ├── stateRules.js               # TX/CA/FL/ALTA rule registry
│   ├── aiDiagnostics.js            # Claude API wrapper + fallback
│   ├── kmsSecurity.js              # KMS encrypt/decrypt + HMAC audit sig
│   ├── bai2Parser.js               # BAI2 bank statement parser
│   ├── s3IngestWorker.js           # S3-triggered Lambda handler
│   └── dailyRunner.js              # EventBridge cron Lambda (daily 3-way)
├── frontend/
│   ├── package.json                # React + Vite deps
│   ├── vite.config.js              # dev server + /api proxy
│   ├── index.html                  # Vite entry
│   └── src/
│       ├── main.jsx                # React root
│       ├── App.jsx                 # Dashboard
│       ├── AuthPanel.jsx           # Login / Signup / Demo mode
│       └── styles.css              # Dark theme
├── scripts/
│   └── runDailyLocal.js            # invoke dailyRunner locally
├── test/
│   ├── bai2Parser.test.js
│   ├── reconciliationEngine.test.js
│   └── fixtures/sample.bai
└── docs/
    ├── explain-like-im-5.md
    └── PROJECT_DOCUMENTATION.md    # <-- this file
```

---

## 8. What's been built (completed work)

**Ab tak jo kaam ho chuka hai** — organized by the 6-phase sprint plan.

### ✅ Phase 1 — Foundation (Days 1–2)
- [x] Repo scaffold with `package.json` + `.gitignore`
- [x] `serverless.yml` — AWS Lambda, API Gateway, S3 bucket, KMS key, IAM roles
- [x] `schema.sql` — 8 tables with RLS policies + seed rows for STARTER/GROWTH/ENTERPRISE plans
- [x] Row-Level Security policies on all tenant tables using `app.current_tenant_id` session var
- [x] Frontend scaffold — React 18 + Vite

### ✅ Phase 2 — Security & Ingestion (Days 3–4)
- [x] `src/kmsSecurity.js` — KMS field encryption. **Throws on failure — no silent base64 fallback** (vendor bug fixed)
- [x] HMAC-SHA256 audit log signing with tamper-evident timestamps
- [x] `src/bai2Parser.js` — parses record types 01/03/16/49 with 88-continuations
- [x] `src/s3IngestWorker.js` — S3-triggered Lambda, tenant-scoped usage metric recording
- [x] BAI2 parser unit tests (4 tests, real fixture file)

### ✅ Phase 3 — Business logic (Days 5–6)
- [x] `src/stateRules.js` — TX (TDI P-27), CA (DFPI § 12413.5), FL (FLOIR 69O-186.008), ALTA default
- [x] Negative sub-ledger enforcement per state rule
- [x] `src/tenantService.js` — signup workflow (Stripe customer → tenant → admin user), quota enforcement
- [x] `src/reconciliationEngine.js` — 3-way math in cents (avoids float drift), sub-ledger compliance evaluation
- [x] `src/aiDiagnostics.js` — Claude 3.5 Sonnet integration with **safe JSON extraction + fallback** (vendor bug fixed)
- [x] Reconciliation engine unit tests (6 tests, including sub-ledger + float precision)

### ✅ Phase 4 — API & Frontend (Days 7–8)
- [x] `src/tenantMiddleware.js` — JWT verify + **transactional RLS session** (vendor bug fixed: `BEGIN`/`COMMIT` wrap + parameterized `set_config`)
- [x] `src/server.js` — Express routes: `/health`, `/api/v1/saas/signup`, `/api/v1/auth/login`, `/api/v1/reconcile/run`, `/api/v1/ingest/bai2`, `/api/v1/reconciliations/recent`
- [x] `src/lambda.js` — serverless-http wrapper
- [x] `src/authService.js` — bcryptjs password hashing, JWT issuance, login endpoint (added beyond vendor scope)
- [x] `frontend/src/App.jsx` — dark dashboard with jurisdiction picker, grouped balance inputs, live preview panel, AI diagnostics display, recent runs table
- [x] `frontend/src/AuthPanel.jsx` — real Login / Signup / Demo-mode toggle (replaces vendor's "paste JWT" placeholder)
- [x] `frontend/src/styles.css` — dark theme with tokens, gradient auth screen, status hero cards, calc ladder
- [x] Users can create an account and log in end-to-end (bcrypt verify → 24h JWT)
- [x] **Demo mode** — one-click "Explore without signup" button, canned data, no backend required

### ✅ Phase 5 — Daily automation (Day 9) — the custom addition
- [x] `src/dailyRunner.js` — Lambda that iterates all active tenants × active accounts, runs reconciliation per account
- [x] EventBridge cron rule (`cron(0 6 * * ? *)`) wired in `serverless.yml`
- [x] SES email alerts to tenant ADMIN when `VARIANCE_DETECTED` or `NON_COMPLIANT`
- [x] Idempotency via UNIQUE constraint on `(escrow_account_id, run_date)` + `ON CONFLICT DO NOTHING`
- [x] Baseline inheritance — carries forward last known bank statement fields until a new BAI2 lands
- [x] Skip-with-note when no prior baseline exists (`SKIPPED_NO_BASELINE`)
- [x] `scripts/runDailyLocal.js` + `npm run daily:local` — invoke the runner locally against any date
- [x] Signed audit log entry per daily run with `triggered_by = 'DAILY_CRON'`

### ✅ Critical vendor bugs fixed (called out in PHASES.md risks)
| # | Vendor bug | Where fixed |
|---|---|---|
| 1 | `SET LOCAL` outside a transaction — RLS silently fails | `tenantMiddleware.js` — wraps in `BEGIN`/`COMMIT` |
| 2 | SQL injection via interpolated `tenant_id` | `tenantMiddleware.js` — uses `set_config($1, true)` |
| 3 | KMS silent fallback to base64 (not encryption) | `kmsSecurity.js` — throws on failure |
| 4 | `users.email UNIQUE` globally (blocks same person at two agencies) | `schema.sql` — `UNIQUE(tenant_id, email)` |
| 5 | Claude response assumed to be valid JSON | `aiDiagnostics.js` — `safeExtractJson` + fallback |
| 6 | No daily scheduler in vendor package | Full Phase 5 delivered |

### ✅ Testing
- [x] 10 unit tests passing (BAI2 parser + reconciliation engine)
- [x] All backend modules load without error (`node -e "require('./src/...')"`)
- [x] Frontend builds clean (`npm run build`)

---

## 9. What's pending

**Kya kaam abhi baaki hai** — the remaining work to reach production go-live.

### ⏳ Phase 6 — Hardening & go-live (Day 10)
- [ ] **Cross-tenant isolation test** — automated test that impersonates Tenant A and confirms it cannot read Tenant B rows even under crafted queries
- [ ] **Daily runner idempotency test** — confirm running the cron twice on the same date does not create duplicate rows
- [ ] **Load test** — 100 concurrent reconciliations
- [ ] **Penetration scan** — OWASP top 10 sweep
- [ ] **AWS deploy to dev stage** — `aws configure` + `serverless deploy --stage dev`
- [ ] **Smoke test on dev** — signup → login → run reconcile → manually invoke daily cron
- [ ] **CloudFront distribution + SSL cert + DNS cutover**
- [ ] **`serverless deploy --stage prod`**
- [ ] **Runbook doc** — tenant onboarding, KMS key rotation, backup restore

### ⏳ Feature gaps (post-MVP)
- [ ] **Login endpoint automated tests** — bad credentials, expired JWT, wrong subdomain
- [ ] **Password reset flow** — email token → new password
- [ ] **Email verification on signup**
- [ ] **MFA / 2FA support** for admin users
- [ ] **`bank_statements` table** — persist BAI2-parsed balances so the daily runner doesn't have to inherit from prior reconciliation rows
- [ ] **Direct Plaid / Open Banking integration** (Email #1 lists this as out-of-scope for v1.0)
- [ ] **Monthly rollup for regulator affidavit** — aggregate 30 daily runs into the statutory monthly attestation
- [ ] **Frontend component tests** (Vitest + React Testing Library)
- [ ] **Native mobile apps** (iOS / Android) — deferred per scope doc
- [ ] **Multi-language support** — English-only for v1.0

### ⏳ Ops / infrastructure
- [ ] **BYPASSRLS service role** for the daily runner so RLS doesn't require the app to own the tables
- [ ] **CloudWatch dashboards** — reconciliation success rate, variance count per day, cron duration
- [ ] **Alarms** — PagerDuty / Slack on cron failure, high variance count, SES bounce rate
- [ ] **Aurora backup verification** — automated restore drill
- [ ] **SOC 2 audit prep** — access reviews, incident response plan

---

## 10. API reference

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | Health check |
| POST | `/api/v1/saas/signup` | none | Create tenant + admin user + Stripe customer; returns auto-login JWT |
| POST | `/api/v1/auth/login` | none | Verify email + password; returns 24h JWT |
| POST | `/api/v1/reconcile/run` | Bearer | Execute 3-way reconciliation for one account |
| POST | `/api/v1/ingest/bai2` | Bearer + multipart | Manual BAI2 file upload |
| GET | `/api/v1/reconciliations/recent` | Bearer | Last 50 reconciliations for the caller's tenant |

### Signup request
```json
POST /api/v1/saas/signup
{
  "agencyName": "Acme Title Co.",
  "stateCode": "TX",
  "adminEmail": "admin@acme.com",
  "password": "min-8-chars"
}
```
**Response 201:**
```json
{
  "success": true,
  "data": {
    "tenantId": "...",
    "subdomain": "acmetitleco",
    "stripeCustomerId": "cus_...",
    "token": "eyJ...",
    "user": { "id": "...", "email": "admin@acme.com", "role": "ADMIN", "tenant_id": "..." }
  }
}
```

### Login request
```json
POST /api/v1/auth/login
{
  "email": "admin@acme.com",
  "password": "min-8-chars",
  "subdomain": "acmetitleco"   // optional — only if same email at multiple agencies
}
```

### Reconcile request
```json
POST /api/v1/reconcile/run
Authorization: Bearer <JWT>
{
  "escrow_account_id": "uuid",
  "run_date": "2026-08-12",
  "trial_balance": 1425800.50,
  "book_balance": 1425800.50,
  "bank_statement_balance": 1438300.50,
  "deposits_in_transit": 0,
  "outstanding_checks": 25000
}
```

---

## 11. Database schema

**Tables**
- `subscription_plans` — STARTER / GROWTH / ENTERPRISE tiers
- `tenants` — agency records, one per customer
- `users` — email + password_hash + role (`ADMIN`, `ESCROW_OFFICER`, `AUDITOR_READONLY`)
- `escrow_accounts` — bank accounts per tenant, `account_number_encrypted` via KMS
- `escrow_file_ledgers` — individual guaranty file balances (used for trial balance sum)
- `daily_reconciliations` — 3-way results with `reconciled_bank_balance` and `variance` as **GENERATED** columns
- `tenant_usage_metrics` — metering for quota enforcement
- `audit_logs` — HMAC-SHA256 signed action log

**RLS policies** — every tenant table has:
```sql
CREATE POLICY tenant_isolation_X ON X
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);
```

**Indexes**
- `idx_reconciliations_tenant_date` on `(tenant_id, run_date)`
- `idx_reconciliations_status` on `(tenant_id, status) WHERE status <> 'BALANCED'` (partial)
- `idx_usage_tenant_month` on `(tenant_id, timestamp)`
- `idx_ledgers_account` on `(escrow_account_id)`

---

## 12. Configuration

**`.env` file at project root** (copy from `.env.example`):

| Variable | Purpose | Required? |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | Yes for live use |
| `JWT_SECRET` | Signing key for JWTs (min 32 chars) | Yes to start server |
| `STRIPE_SECRET_KEY` | Stripe test/live key | Yes for signup |
| `ANTHROPIC_API_KEY` | Claude API key | Optional (fallback used if missing) |
| `KMS_KEY_ARN` | AWS KMS key ARN | Yes for escrow account encrypt |
| `AWS_REGION` | AWS region (default us-east-1) | Optional |
| `ALERT_FROM_ADDRESS` | SES verified From address | Optional |
| `DASHBOARD_URL` | Link included in SES alerts | Optional |

---

## 13. How to run

### Local development

```powershell
# 1. Install deps
npm install

# 2. Configure .env (copy from .env.example, fill values)

# 3. Load schema into local Postgres
psql -U postgres -d smartrecon -f schema.sql
# ...or use pgAdmin GUI Query Tool

# 4. Start backend
npm start
# Output: SmartRecon API listening on :3000

# 5. In a second terminal, start frontend
cd frontend
npm install
npm run dev
# Output: Vite server at http://localhost:5173

# 6. Open http://localhost:5173 in browser
```

### Demo mode (no backend, no database)
Just run the frontend and click **"Explore in demo mode (no signup)"** on the login screen.

### Run the daily runner locally
```powershell
npm run daily:local             # today
npm run daily:local 2026-08-01  # specific date
```

### Deploy to AWS
```powershell
# Set SSM parameters once
aws ssm put-parameter --name /smartrecon/dev/database-url --value "postgres://..." --type SecureString
aws ssm put-parameter --name /smartrecon/dev/jwt-secret --value "..." --type SecureString
aws ssm put-parameter --name /smartrecon/dev/anthropic-key --value "sk-ant-..." --type SecureString
aws ssm put-parameter --name /smartrecon/dev/stripe-secret --value "sk_test_..." --type SecureString

# Deploy
npm run deploy:dev              # dev stage
npm run deploy:prod             # production
```

---

## 14. Testing strategy

**Level 1 — unit tests** (10 tests, ~90ms)
```powershell
npm test
```
Covers BAI2 parser edge cases + reconciliation math (float drift, TX rules, sub-ledger enforcement).

**Level 2 — integration tests** (pending, Phase 6)
Cross-tenant isolation + daily runner idempotency (must run against a real Postgres to be meaningful).

**Level 3 — manual UI test** — 7-step script in [docs/](docs/) covering green path, off-balance, advanced fields, sign-out, auth toggle.

**Level 4 — full end-to-end** — signup → login → reconcile → daily cron → SES email, executed on AWS dev stage during Phase 6 smoke test.

---

## 15. Security model

**Tenant isolation** — PostgreSQL Row-Level Security policies check `app.current_tenant_id` on every query. Middleware sets this via `set_config($1, true)` inside a transaction, so a forgotten transaction wrap or SQL injection can't leak data across tenants.

**Password storage** — bcryptjs at cost factor 10. Never logged, never returned in responses.

**JWT** — HS256 signed with `JWT_SECRET` (min 32 chars recommended). 24-hour expiry.

**Field-level encryption** — escrow account numbers encrypted with AWS KMS envelope encryption. Ciphertext stored as base64 in `escrow_accounts.account_number_encrypted`.

**Audit log integrity** — every mutating action produces an HMAC-SHA256 signature over `(tenant_id, action, payload, timestamp)`. Signatures stored in `audit_logs.signature_digest`. Tampering breaks the digest.

**Secrets** — never in code. Loaded from `.env` locally and AWS SSM Parameter Store (SecureString) in production.

**HTTPS** — CloudFront terminates TLS in production. Local dev is plain HTTP.

---

## 16. Compliance coverage

| Jurisdiction | Regulator | Statute | Affidavit text | Negative sub-ledger | Reimbursement window |
|---|---|---|---|---|---|
| Texas | TDI | Rule P-27 | Auto-generated | Not allowed | 45 days |
| California | DFPI | Insurance Code § 12413.5 | Auto-generated | Not allowed | 45 days |
| Florida | FLOIR | Rule 69O-186.008 | Auto-generated | Not allowed | 45 days |
| Other | ALTA Best Practices | Pillar 2 | Auto-generated | Not allowed | 45 days |

Rules are declarative in `src/stateRules.js`. Adding a new state = one entry in the `STATE_RULES` object.

---

## 17. Pricing / business model

| Plan | Monthly | Escrow accounts | Reconciliations / mo | AI diagnostics |
|---|---|---|---|---|
| **STARTER** | $299 | 3 | 100 | ❌ |
| **GROWTH** | $799 | 10 | 500 | ✅ |
| **ENTERPRISE** | $2,499 | 100 | 10,000 | ✅ |

Quotas enforced in `tenantService.verifyUsageQuotas()` before every `/reconcile/run` call. Exceeding the monthly cap returns HTTP 402 with `code=QUOTA_EXCEEDED`.

Billed via **Stripe subscriptions**, customer object created at signup.

---

## 18. Frequently asked questions

**Q: Why daily instead of monthly?**
A: Regulator requires monthly but the 45-day shortage reimbursement window shrinks with detection delay. Catching a shortage on day 1 gives 44 days to reimburse. On day 30, only 15. Daily also catches fraud fast.

**Q: What data does SmartRecon connect to?**
A: Bank statements in BAI2 format via S3 (automated) or REST upload. Direct Plaid / Open Banking is deferred.

**Q: What if Claude AI is wrong?**
A: The math is deterministic (PostgreSQL GENERATED columns). Claude only explains *possible* causes. Humans verify.

**Q: How is one tenant prevented from seeing another's data?**
A: PostgreSQL Row-Level Security. Enforced at the database layer, not the app layer. Even a bug in application code cannot leak data across tenants.

**Q: What certifications does SmartRecon have?**
A: None yet. SOC 2 and HIPAA are post-MVP work.

**Q: Can I test the UI without setting up a database?**
A: Yes — click "Explore in demo mode (no signup)" on the login screen. Fully client-side with canned data.

**Q: What is a BAI2 file?**
A: Bank Administration Institute Standard format for bank statement exchange. Records 01/03/16/49 with 88-line continuations. Every US bank supports it.

**Q: How do I add a new state's rules?**
A: One entry in `src/stateRules.js` under `STATE_RULES`. That's it.

**Q: What happens if AWS SES is down?**
A: Reconciliation still completes and rows still land in the database. Only the alert email fails, logged with `[Daily] SES alert failed for tenant X`. Users still see the variance on the dashboard.

**Q: Can two admins share the same email at different agencies?**
A: Yes. Emails are unique **per tenant**, not globally. Login requires the subdomain to disambiguate.

---

**Document owner:** SmartRecon engineering
**Contact:** yogesh.mehla@gmail.com · tushar888shukla@gmail.com
**Source vendor blueprint:** Ali Khoyee (mr.khoyee@gmail.com) — 2026-08-07 emails
