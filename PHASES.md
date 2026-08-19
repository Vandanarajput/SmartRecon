# SmartRecon — Project Phases

**Goal:** Multi-tenant SaaS platform that runs **daily** 3-way escrow reconciliation for title agencies with AI-powered variance diagnostics.

**Sprint window:** 10 working days, 3 engineers (Backend Lead, Full-Stack, DevOps).

---

## Phase 1 — Foundation (Days 1–2)
**Owner:** Backend Lead + DevOps

Set up everything else depends on: repo, cloud provisioning, database schema, secrets.

- [ ] Repo scaffold + `package.json` + `.gitignore`
- [ ] `serverless.yml` — AWS Lambda, API Gateway, S3 bucket, KMS key
- [ ] `schema.sql` — tables + Row-Level Security policies + subscription plan seed rows
- [ ] Provision Aurora Serverless v2 PostgreSQL
- [ ] Store secrets in AWS SSM Parameter Store (`database-url`, `jwt-secret`, `anthropic-key`, `stripe-secret`)
- [ ] Frontend scaffold (React + Vite)

**Exit criteria:** `serverless deploy` succeeds to a dev stage. `psql -f schema.sql` runs clean. RLS enabled on every tenant table.

---

## Phase 2 — Security & Ingestion (Days 3–4)
**Owner:** Backend Lead + DevOps

Encrypt sensitive data, sign audit logs, parse bank files.

- [ ] `src/kmsSecurity.js` — KMS field encryption + HMAC-SHA256 audit signatures (throw on KMS failure, no silent base64 fallback)
- [ ] `src/bai2Parser.js` — parse BAI2 record types 01/03/16/49 with 88 continuations
- [ ] `src/s3IngestWorker.js` — Lambda triggered by S3 `.bai`/`.txt` uploads
- [ ] Unit tests for parser on sample BAI2 file

**Exit criteria:** Sample BAI2 file dropped into S3 gets parsed and logged. Encrypt/decrypt round-trip works against real KMS key.

---

## Phase 3 — Business Logic (Days 5–6)
**Owner:** Backend Lead + Full-Stack

The core reconciliation brain.

- [ ] `src/stateRules.js` — TX (TDI P-27), CA (DFPI §12413.5), FL (FLOIR 69O-186.008), ALTA default
- [ ] `src/tenantService.js` — signup workflow: create tenant → Stripe customer → admin user
- [ ] Quota enforcement (STARTER 100/mo, GROWTH 500/mo, ENTERPRISE 10,000/mo)
- [ ] 3-way reconciliation math (already in DB as GENERATED columns — verify)
- [ ] Claude AI variance diagnostics (`claude-3-5-sonnet-20241022`)

**Exit criteria:** Given trial/book/bank inputs, engine returns BALANCED or VARIANCE_DETECTED with AI root-cause summary and recommended action.

---

## Phase 4 — API & Frontend (Days 7–8)
**Owner:** Full-Stack + Backend Lead

Wire everything together with a usable UI.

- [ ] `src/server.js` — Express app with `saasTenantMiddleware`
- [ ] **CRITICAL FIX:** wrap tenant context in `BEGIN`/`COMMIT` transaction so `SET LOCAL app.current_tenant_id` actually works
- [ ] **CRITICAL FIX:** use `set_config('app.current_tenant_id', $1, true)` with parameterized query — no string interpolation of tenant_id
- [ ] `src/lambda.js` — `serverless-http` wrapper
- [ ] REST endpoints: `/saas/signup`, `/reconcile/run`, `/ingest/bai2`
- [ ] `frontend/src/App.jsx` — dark-mode dashboard with jurisdiction picker, balance inputs, AI diagnostics panel
- [ ] JWT auth flow

**Exit criteria:** Full loop works from browser: login → pick state → enter balances → see reconciliation result + AI explanation.

---

## Phase 5 — Daily Automation (Day 9) ★ our custom addition
**Owner:** DevOps + Backend Lead

Regulator requires monthly. We run **daily**. This phase adds what's missing from the vendor blueprint.

- [ ] `src/dailyRunner.js` — Lambda that loops over every active tenant → every escrow account → runs `/reconcile/run` logic
- [ ] EventBridge cron rule (`cron(0 6 * * ? *)` = 6 AM UTC daily)
- [ ] Alerting: email tenant admin when `VARIANCE_DETECTED`
- [ ] Idempotency: `UNIQUE(escrow_account_id, run_date)` prevents double-runs
- [ ] Backfill script for accounts with missing days

**Exit criteria:** Manually invoke `dailyRunner` handler; every account gets one reconciliation row for today. Cron rule visible in EventBridge console.

---

## Phase 6 — Hardening & Go-Live (Day 10)
**Owner:** Whole team

- [ ] Cross-tenant isolation test — confirm Tenant A JWT cannot read Tenant B rows even with crafted queries
- [ ] Load test: 100 concurrent reconciliations
- [ ] Pen-test scan (OWASP top 10)
- [ ] CloudFront distribution + SSL cert + DNS cutover
- [ ] `serverless deploy --stage prod`
- [ ] Runbook doc: how to onboard a tenant, rotate KMS key, restore from backup

**Exit criteria:** Production URL live, first paying tenant onboarded, daily cron confirmed running.

---

## Known Risks (from vendor blueprint review)

| # | Risk | Phase to fix |
|---|---|---|
| 1 | `SET LOCAL` outside transaction — RLS silently fails | Phase 4 |
| 2 | SQL injection via string-interpolated `tenant_id` | Phase 4 |
| 3 | KMS falls back to base64 on error (not encryption) | Phase 2 |
| 4 | `users.email UNIQUE` globally blocks same person at two tenants | Phase 1 (schema fix) |
| 5 | Claude response assumed to be valid JSON | Phase 3 |
| 6 | No daily scheduler in vendor package | Phase 5 |
