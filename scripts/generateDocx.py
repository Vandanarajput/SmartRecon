"""
Generate PROJECT_DOCUMENTATION.docx from a structured content definition.

Mirrors the content of docs/PROJECT_DOCUMENTATION.md but uses python-docx
to produce a properly formatted Word document (headings, tables, code
blocks, bullet lists) rather than raw markdown-to-docx conversion.

Usage:  python scripts/generateDocx.py
Output: docs/PROJECT_DOCUMENTATION.docx
"""

from pathlib import Path
from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement


PROJECT_ROOT = Path(__file__).resolve().parent.parent
OUT = PROJECT_ROOT / "docs" / "PROJECT_DOCUMENTATION.docx"


def set_cell_bg(cell, color_hex):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), color_hex)
    tc_pr.append(shd)


def add_code_block(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.25)
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(8)
    run = p.add_run(text)
    run.font.name = "Consolas"
    run.font.size = Pt(9)
    run.font.color.rgb = RGBColor(0x1F, 0x2A, 0x44)
    # gray background via paragraph shading
    p_pr = p._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), "F5F5F5")
    p_pr.append(shd)


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph(item, style="List Bullet")
        p.paragraph_format.space_after = Pt(2)


def add_table(doc, headers, rows, col_widths=None):
    t = doc.add_table(rows=1 + len(rows), cols=len(headers))
    t.style = "Light Grid Accent 1"

    hdr = t.rows[0].cells
    for i, h in enumerate(headers):
        hdr[i].text = ""
        run = hdr[i].paragraphs[0].add_run(h)
        run.bold = True
        run.font.size = Pt(10)
        set_cell_bg(hdr[i], "4F46E5")
        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)

    for r, row in enumerate(rows, start=1):
        for c, val in enumerate(row):
            cell = t.rows[r].cells[c]
            cell.text = ""
            p = cell.paragraphs[0]
            run = p.add_run(str(val))
            run.font.size = Pt(9)

    if col_widths:
        for row in t.rows:
            for i, w in enumerate(col_widths):
                row.cells[i].width = Inches(w)

    doc.add_paragraph()  # spacer


def add_para(doc, text, bold=False, italic=False, size=11):
    p = doc.add_paragraph()
    r = p.add_run(text)
    r.bold = bold
    r.italic = italic
    r.font.size = Pt(size)
    return p


def add_kv(doc, k, v):
    p = doc.add_paragraph()
    r1 = p.add_run(f"{k}: ")
    r1.bold = True
    r2 = p.add_run(str(v))


def build():
    doc = Document()

    # Default style
    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)

    # ---------- Title ----------
    title = doc.add_heading("SmartRecon — Project Documentation", level=0)
    title.alignment = WD_ALIGN_PARAGRAPH.LEFT

    add_kv(doc, "Version", "1.0.0-dev")
    add_kv(doc, "Last updated", "2026-08-12")
    add_kv(doc, "Sprint window", "10 working days")
    add_kv(doc, "Delivery target", "Production-ready multi-tenant SaaS")
    doc.add_paragraph()

    # ---------- 1. Executive summary ----------
    doc.add_heading("1. Executive summary", level=1)
    add_para(doc,
        "SmartRecon is a multi-tenant SaaS platform that automates daily 3-way escrow reconciliation "
        "for title insurance agencies, escrow firms, and underwriters. It ingests bank statement files "
        "(BAI2 format), performs deterministic 3-way balance calculations, enforces state-specific "
        "statutory rules (TX / CA / FL / ALTA), and uses Claude AI to explain any variance in plain English."
    )
    doc.add_heading("Key differentiators", level=2)
    add_bullets(doc, [
        "Daily reconciliation, not monthly (regulator minimum)",
        "AI-driven variance root-cause diagnostics via Claude 3.5 Sonnet",
        "PostgreSQL Row-Level Security for unbreakable multi-tenant isolation",
        "Cryptographically signed audit logs (HMAC-SHA256)",
        "Field-level encryption of sensitive escrow account numbers via AWS KMS",
    ])

    # ---------- 2. Problem statement ----------
    doc.add_heading("2. Problem statement", level=1)
    add_para(doc,
        "State insurance regulators require title agencies to perform monthly 3-way reconciliations "
        "proving that: Trial balance = Book balance = Reconciled bank balance."
    )
    add_para(doc,
        "Failure to reconcile within the statutory window (typically 45 days for shortage reimbursement) "
        "can result in fines, license suspension, or referral to the state attorney general."
    )
    doc.add_heading("Current pain", level=2)
    add_bullets(doc, [
        "Most agencies do this manually in Excel — 1 to 3 days per month per account",
        "Errors compound over 30 days before discovery",
        "45-day reimbursement window shrinks as detection slips",
        "No AI or automated diagnostics — humans must manually investigate variances",
        "No cross-jurisdictional support baked in",
    ])
    doc.add_heading("Regulatory scope", level=2)
    add_bullets(doc, [
        "Texas TDI Rule P-27",
        "California DFPI § 12413.5",
        "Florida FLOIR Rule 69O-186.008",
        "ALTA Best Practices Pillar 2 (default)",
    ])

    # ---------- 3. Solution ----------
    doc.add_heading("3. Solution", level=1)
    add_para(doc, "SmartRecon collapses the monthly reconciliation slog into a daily automated check.")
    doc.add_heading("How it works — 6 steps", level=2)
    add_bullets(doc, [
        "Bank drops a BAI2 statement file into an S3 bucket (or user uploads it)",
        "Lambda parser extracts account balances and transactions",
        "Every night at 06:00 UTC, EventBridge triggers the daily runner",
        "The runner iterates every active tenant × every active escrow account",
        "It computes the 3-way variance server-side (via PostgreSQL GENERATED columns)",
        "If off balance, it calls Claude AI for a root-cause explanation and emails the tenant admin via AWS SES",
    ])
    add_para(doc, "End-to-end latency: ~15 minutes per tenant, fully autonomous.", italic=True)

    # ---------- 4. Use cases ----------
    doc.add_heading("4. Use cases", level=1)
    use_cases = [
        ("Use case 1 — Solo title agency (Starter tier)",
         "Small-town title company, 3 escrow accounts, 1 escrow officer, 1 admin.",
         "Eliminates the manual monthly slog. Escrow officer arrives Monday morning to a green 'balanced' dashboard, sends the affidavit to the underwriter, moves on."),
        ("Use case 2 — Growing agency with a compliance officer (Growth tier)",
         "Regional title firm, 10 accounts, dedicated compliance officer.",
         "Compliance officer gets daily proof-of-balance for every account, generates the monthly TDI affidavit with one click, receives an SES email the instant any variance appears."),
        ("Use case 3 — Multi-state enterprise (Enterprise tier)",
         "National underwriter, 100 escrow accounts, operations in TX + CA + FL.",
         "Jurisdiction-specific rules applied per account, one dashboard for all agencies under the umbrella, RLS ensures branch A cannot see branch B, single Stripe billing at the enterprise level."),
        ("Use case 4 — Auditor / regulator handoff",
         "External CPA or state examiner.",
         "AUDITOR_READONLY role sees full history plus cryptographically signed audit trail without any write access. Signatures prove logs were not tampered with post-hoc."),
        ("Use case 5 — Fraud detection early-warning",
         "Agency owner suspecting internal theft.",
         "Daily reconciliation surfaces a shortage within 24 hours instead of 30 days. AI diagnostic notes if the pattern looks like unauthorized withdrawals versus a legitimate operational cause."),
    ]
    for title_, persona, value in use_cases:
        doc.add_heading(title_, level=2)
        add_kv(doc, "Persona", persona)
        add_kv(doc, "Value", value)

    # ---------- 5. System architecture ----------
    doc.add_heading("5. System architecture", level=1)
    add_code_block(doc,
        "                                  [ React SPA Frontend ]\n"
        "                                            |\n"
        "                                            v\n"
        "                                 [ CloudFront WAF / CDN ]\n"
        "                                            |\n"
        "                                            v\n"
        "                             [ AWS API Gateway (HTTP) ]\n"
        "                                            |\n"
        "         +----------------------------------+----------------------------------+\n"
        "         |                                  |                                  |\n"
        "         v                                  v                                  v\n"
        "[ Tenant Auth Middleware ]     [ Core Business Logic ]         [ BAI2 S3 Worker Lambda ]\n"
        " (JWT + PostgreSQL RLS)          (State Rules + Claude AI)      (S3-triggered ingest)\n"
        "         |                                  |                                  |\n"
        "         |             [ Daily Runner Lambda (EventBridge cron 06:00 UTC) ]     |\n"
        "         |                                  |                                  |\n"
        "         +----------------------------------+----------------------------------+\n"
        "                                            |\n"
        "                                            v\n"
        "                       [ AWS Aurora Serverless v2 (PostgreSQL) ]\n"
        "                       [   AWS KMS Encrypted Vault                ]\n"
        "                       [   AWS SES (variance alert emails)        ]"
    )

    doc.add_heading("Data flow — reconciliation request", level=2)
    add_bullets(doc, [
        "User signs in → frontend gets JWT",
        "User submits balances → JWT verified → middleware opens PG transaction and sets app.current_tenant_id",
        "Business logic runs 3-way math via reconciliationEngine.js",
        "If variance != 0 → aiDiagnostics.js calls Claude API",
        "Row inserted into daily_reconciliations with ON CONFLICT DO UPDATE",
        "Usage metric recorded, audit log signed and inserted",
        "Response returned to frontend",
    ])

    # ---------- 6. Tech stack ----------
    doc.add_heading("6. Technology stack", level=1)
    add_table(doc, ["Layer", "Technology"], [
        ["Frontend framework", "React 18 + Vite"],
        ["Frontend hosting", "AWS CloudFront + S3"],
        ["API framework", "Node.js 18 + Express"],
        ["API hosting", "AWS Lambda (via serverless-http)"],
        ["Gateway", "AWS API Gateway (HTTP API)"],
        ["Database", "AWS Aurora Serverless v2 (PostgreSQL 15+)"],
        ["Tenant isolation", "PostgreSQL Row-Level Security"],
        ["Encryption", "AWS KMS (envelope)"],
        ["Object storage", "AWS S3 (BAI2 file drops)"],
        ["Scheduling", "AWS EventBridge (cron)"],
        ["Email delivery", "AWS SES"],
        ["Auth", "Custom (bcryptjs + jsonwebtoken)"],
        ["AI", "Anthropic Claude 3.5 Sonnet"],
        ["Billing", "Stripe"],
        ["IaC", "Serverless Framework v3"],
    ], col_widths=[1.8, 4.2])

    # ---------- 7. Project structure ----------
    doc.add_heading("7. Project structure", level=1)
    add_code_block(doc,
        "smartrecon-platform/\n"
        "├── README.md\n"
        "├── PHASES.md                       # 6-phase sprint plan\n"
        "├── package.json                    # backend deps + scripts\n"
        "├── serverless.yml                  # AWS Lambda + API Gateway + S3 + KMS + cron\n"
        "├── schema.sql                      # PostgreSQL schema + RLS policies + seed\n"
        "├── .env.example                    # required env vars template\n"
        "├── src/\n"
        "│   ├── lambda.js                   # serverless-http wrapper\n"
        "│   ├── server.js                   # Express app (routes)\n"
        "│   ├── tenantMiddleware.js         # JWT verify + RLS session setup\n"
        "│   ├── authService.js              # login, password hashing, JWT issue\n"
        "│   ├── tenantService.js            # signup, Stripe customer, quotas\n"
        "│   ├── reconciliationEngine.js     # 3-way math (cent-precision)\n"
        "│   ├── stateRules.js               # TX/CA/FL/ALTA rule registry\n"
        "│   ├── aiDiagnostics.js            # Claude API wrapper + fallback\n"
        "│   ├── kmsSecurity.js              # KMS encrypt/decrypt + HMAC audit sig\n"
        "│   ├── bai2Parser.js               # BAI2 bank statement parser\n"
        "│   ├── s3IngestWorker.js           # S3-triggered Lambda handler\n"
        "│   └── dailyRunner.js              # EventBridge cron Lambda (daily 3-way)\n"
        "├── frontend/\n"
        "│   ├── package.json\n"
        "│   ├── vite.config.js\n"
        "│   ├── index.html\n"
        "│   └── src/\n"
        "│       ├── main.jsx\n"
        "│       ├── App.jsx\n"
        "│       ├── AuthPanel.jsx\n"
        "│       └── styles.css\n"
        "├── scripts/\n"
        "│   ├── runDailyLocal.js\n"
        "│   └── generateDocx.py\n"
        "├── test/\n"
        "│   ├── bai2Parser.test.js\n"
        "│   ├── reconciliationEngine.test.js\n"
        "│   └── fixtures/sample.bai\n"
        "└── docs/\n"
        "    ├── explain-like-im-5.md\n"
        "    ├── PROJECT_DOCUMENTATION.md\n"
        "    └── PROJECT_DOCUMENTATION.docx"
    )

    # ---------- 8. What's been built ----------
    doc.add_heading("8. What's been built (completed work)", level=1)
    add_para(doc, "Ab tak jo kaam ho chuka hai — organized by the 6-phase sprint plan.", italic=True)

    phases = [
        ("Phase 1 — Foundation (Days 1–2) ✅", [
            "Repo scaffold with package.json + .gitignore",
            "serverless.yml — AWS Lambda, API Gateway, S3 bucket, KMS key, IAM roles",
            "schema.sql — 8 tables with RLS policies + seed rows for STARTER/GROWTH/ENTERPRISE plans",
            "Row-Level Security policies on all tenant tables using app.current_tenant_id session var",
            "Frontend scaffold — React 18 + Vite",
        ]),
        ("Phase 2 — Security & Ingestion (Days 3–4) ✅", [
            "src/kmsSecurity.js — KMS field encryption. Throws on failure — no silent base64 fallback (vendor bug fixed)",
            "HMAC-SHA256 audit log signing with tamper-evident timestamps",
            "src/bai2Parser.js — parses record types 01/03/16/49 with 88-continuations",
            "src/s3IngestWorker.js — S3-triggered Lambda, tenant-scoped usage metric recording",
            "BAI2 parser unit tests (4 tests, real fixture file)",
        ]),
        ("Phase 3 — Business logic (Days 5–6) ✅", [
            "src/stateRules.js — TX (TDI P-27), CA (DFPI § 12413.5), FL (FLOIR 69O-186.008), ALTA default",
            "Negative sub-ledger enforcement per state rule",
            "src/tenantService.js — signup workflow (Stripe customer → tenant → admin user), quota enforcement",
            "src/reconciliationEngine.js — 3-way math in cents (avoids float drift), sub-ledger compliance evaluation",
            "src/aiDiagnostics.js — Claude 3.5 Sonnet integration with safe JSON extraction + fallback (vendor bug fixed)",
            "Reconciliation engine unit tests (6 tests, including sub-ledger + float precision)",
        ]),
        ("Phase 4 — API & Frontend (Days 7–8) ✅", [
            "src/tenantMiddleware.js — JWT verify + transactional RLS session (vendor bug fixed: BEGIN/COMMIT wrap + parameterized set_config)",
            "src/server.js — Express routes: /health, signup, login, reconcile, ingest/bai2, recent",
            "src/lambda.js — serverless-http wrapper",
            "src/authService.js — bcryptjs password hashing, JWT issuance, login endpoint (added beyond vendor scope)",
            "frontend/src/App.jsx — dark dashboard with jurisdiction picker, grouped balance inputs, live preview, AI diagnostics, recent runs",
            "frontend/src/AuthPanel.jsx — real Login / Signup / Demo-mode toggle (replaces vendor's 'paste JWT' placeholder)",
            "frontend/src/styles.css — dark theme with tokens, gradient auth screen, status hero cards, calc ladder",
            "Users can create an account and log in end-to-end (bcrypt verify → 24h JWT)",
            "Demo mode — one-click 'Explore without signup' button, canned data, no backend required",
        ]),
        ("Phase 5 — Daily automation (Day 9) ✅ — the custom addition", [
            "src/dailyRunner.js — Lambda that iterates all active tenants × active accounts",
            "EventBridge cron rule (cron(0 6 * * ? *)) wired in serverless.yml",
            "SES email alerts to tenant ADMIN when VARIANCE_DETECTED or NON_COMPLIANT",
            "Idempotency via UNIQUE constraint on (escrow_account_id, run_date) + ON CONFLICT DO NOTHING",
            "Baseline inheritance — carries forward last known bank statement fields until a new BAI2 lands",
            "Skip-with-note when no prior baseline exists (SKIPPED_NO_BASELINE)",
            "scripts/runDailyLocal.js + npm run daily:local — invoke the runner locally against any date",
            "Signed audit log entry per daily run with triggered_by = 'DAILY_CRON'",
        ]),
    ]
    for title_, items in phases:
        doc.add_heading(title_, level=2)
        add_bullets(doc, items)

    doc.add_heading("Critical vendor bugs fixed", level=2)
    add_table(doc, ["#", "Vendor bug", "Where fixed"], [
        ["1", "SET LOCAL outside a transaction — RLS silently fails", "tenantMiddleware.js — wraps in BEGIN/COMMIT"],
        ["2", "SQL injection via interpolated tenant_id", "tenantMiddleware.js — uses set_config($1, true)"],
        ["3", "KMS silent fallback to base64 (not encryption)", "kmsSecurity.js — throws on failure"],
        ["4", "users.email UNIQUE globally (blocks same person at two agencies)", "schema.sql — UNIQUE(tenant_id, email)"],
        ["5", "Claude response assumed to be valid JSON", "aiDiagnostics.js — safeExtractJson + fallback"],
        ["6", "No daily scheduler in vendor package", "Full Phase 5 delivered"],
    ], col_widths=[0.4, 3.0, 3.0])

    doc.add_heading("Testing", level=2)
    add_bullets(doc, [
        "10 unit tests passing (BAI2 parser + reconciliation engine)",
        "All backend modules load without error",
        "Frontend builds clean (npm run build)",
    ])

    # ---------- 9. What's pending ----------
    doc.add_heading("9. What's pending", level=1)
    add_para(doc, "Kya kaam abhi baaki hai — the remaining work to reach production go-live.", italic=True)

    doc.add_heading("Phase 6 — Hardening & go-live (Day 10)", level=2)
    add_bullets(doc, [
        "Cross-tenant isolation test — automated test that impersonates Tenant A and confirms it cannot read Tenant B rows",
        "Daily runner idempotency test — confirm running the cron twice on the same date does not create duplicate rows",
        "Load test — 100 concurrent reconciliations",
        "Penetration scan — OWASP top 10 sweep",
        "AWS deploy to dev stage — aws configure + serverless deploy --stage dev",
        "Smoke test on dev — signup → login → run reconcile → manually invoke daily cron",
        "CloudFront distribution + SSL cert + DNS cutover",
        "serverless deploy --stage prod",
        "Runbook doc — tenant onboarding, KMS key rotation, backup restore",
    ])

    doc.add_heading("Feature gaps (post-MVP)", level=2)
    add_bullets(doc, [
        "Login endpoint automated tests — bad credentials, expired JWT, wrong subdomain",
        "Password reset flow — email token → new password",
        "Email verification on signup",
        "MFA / 2FA support for admin users",
        "bank_statements table — persist BAI2-parsed balances so the daily runner does not have to inherit from prior reconciliation rows",
        "Direct Plaid / Open Banking integration (Email #1 lists this as out-of-scope for v1.0)",
        "Monthly rollup for regulator affidavit — aggregate 30 daily runs into the statutory monthly attestation",
        "Frontend component tests (Vitest + React Testing Library)",
        "Native mobile apps (iOS / Android) — deferred per scope doc",
        "Multi-language support — English-only for v1.0",
    ])

    doc.add_heading("Ops / infrastructure", level=2)
    add_bullets(doc, [
        "BYPASSRLS service role for the daily runner so RLS does not require the app to own the tables",
        "CloudWatch dashboards — reconciliation success rate, variance count per day, cron duration",
        "Alarms — PagerDuty / Slack on cron failure, high variance count, SES bounce rate",
        "Aurora backup verification — automated restore drill",
        "SOC 2 audit prep — access reviews, incident response plan",
    ])

    # ---------- 10. API reference ----------
    doc.add_heading("10. API reference", level=1)
    add_table(doc, ["Method", "Path", "Auth", "Purpose"], [
        ["GET",  "/health", "none", "Health check"],
        ["POST", "/api/v1/saas/signup", "none", "Create tenant + admin + Stripe customer; returns JWT"],
        ["POST", "/api/v1/auth/login", "none", "Verify email + password; returns 24h JWT"],
        ["POST", "/api/v1/reconcile/run", "Bearer", "Execute 3-way reconciliation for one account"],
        ["POST", "/api/v1/ingest/bai2", "Bearer + multipart", "Manual BAI2 file upload"],
        ["GET",  "/api/v1/reconciliations/recent", "Bearer", "Last 50 reconciliations for caller's tenant"],
    ], col_widths=[0.7, 2.4, 1.2, 2.7])

    # ---------- 11. DB schema ----------
    doc.add_heading("11. Database schema", level=1)
    doc.add_heading("Tables", level=2)
    add_bullets(doc, [
        "subscription_plans — STARTER / GROWTH / ENTERPRISE tiers",
        "tenants — agency records, one per customer",
        "users — email + password_hash + role (ADMIN, ESCROW_OFFICER, AUDITOR_READONLY)",
        "escrow_accounts — bank accounts per tenant, account_number_encrypted via KMS",
        "escrow_file_ledgers — individual guaranty file balances",
        "daily_reconciliations — 3-way results with reconciled_bank_balance and variance as GENERATED columns",
        "tenant_usage_metrics — metering for quota enforcement",
        "audit_logs — HMAC-SHA256 signed action log",
    ])
    doc.add_heading("RLS policies", level=2)
    add_code_block(doc,
        "CREATE POLICY tenant_isolation_X ON X\n"
        "  FOR ALL USING (\n"
        "    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID\n"
        "  );"
    )

    # ---------- 12. Configuration ----------
    doc.add_heading("12. Configuration", level=1)
    add_table(doc, ["Variable", "Purpose", "Required?"], [
        ["DATABASE_URL", "PostgreSQL connection string", "Yes for live use"],
        ["JWT_SECRET", "Signing key for JWTs (min 32 chars)", "Yes to start server"],
        ["STRIPE_SECRET_KEY", "Stripe test/live key", "Yes for signup"],
        ["ANTHROPIC_API_KEY", "Claude API key", "Optional (fallback used)"],
        ["KMS_KEY_ARN", "AWS KMS key ARN", "Yes for encrypt"],
        ["AWS_REGION", "AWS region (default us-east-1)", "Optional"],
        ["ALERT_FROM_ADDRESS", "SES verified From address", "Optional"],
        ["DASHBOARD_URL", "Link included in SES alerts", "Optional"],
    ], col_widths=[1.8, 3.0, 1.5])

    # ---------- 13. How to run ----------
    doc.add_heading("13. How to run", level=1)
    doc.add_heading("Local development", level=2)
    add_code_block(doc,
        "npm install\n"
        "psql -U postgres -d smartrecon -f schema.sql\n"
        "npm start                              # backend on :3000\n\n"
        "cd frontend\n"
        "npm install\n"
        "npm run dev                            # frontend on :5173"
    )
    doc.add_heading("Demo mode (no backend, no database)", level=2)
    add_para(doc, "Just run the frontend and click 'Explore in demo mode (no signup)' on the login screen.")

    doc.add_heading("Run the daily runner locally", level=2)
    add_code_block(doc,
        "npm run daily:local             # today\n"
        "npm run daily:local 2026-08-01  # specific date"
    )

    doc.add_heading("Deploy to AWS", level=2)
    add_code_block(doc,
        "aws ssm put-parameter --name /smartrecon/dev/database-url  --value \"...\" --type SecureString\n"
        "aws ssm put-parameter --name /smartrecon/dev/jwt-secret    --value \"...\" --type SecureString\n"
        "aws ssm put-parameter --name /smartrecon/dev/anthropic-key --value \"...\" --type SecureString\n"
        "aws ssm put-parameter --name /smartrecon/dev/stripe-secret --value \"...\" --type SecureString\n\n"
        "npm run deploy:dev              # dev stage\n"
        "npm run deploy:prod             # production"
    )

    # ---------- 14. Testing ----------
    doc.add_heading("14. Testing strategy", level=1)
    add_bullets(doc, [
        "Level 1 — unit tests (10 tests, ~90ms). Run: npm test",
        "Level 2 — integration tests (pending, Phase 6): cross-tenant isolation + daily runner idempotency",
        "Level 3 — manual UI test — 7-step script covering green path, off-balance, advanced fields, sign-out, auth toggle",
        "Level 4 — full end-to-end — signup → login → reconcile → daily cron → SES email (executed on AWS dev during Phase 6)",
    ])

    # ---------- 15. Security ----------
    doc.add_heading("15. Security model", level=1)
    add_bullets(doc, [
        "Tenant isolation — PostgreSQL Row-Level Security on every query",
        "Password storage — bcryptjs at cost factor 10",
        "JWT — HS256 signed with JWT_SECRET (min 32 chars). 24-hour expiry",
        "Field-level encryption — escrow account numbers via AWS KMS envelope encryption",
        "Audit log integrity — HMAC-SHA256 signature over (tenant_id, action, payload, timestamp)",
        "Secrets — never in code. .env locally, AWS SSM Parameter Store (SecureString) in production",
        "HTTPS — CloudFront terminates TLS in production",
    ])

    # ---------- 16. Compliance ----------
    doc.add_heading("16. Compliance coverage", level=1)
    add_table(doc, ["Jurisdiction", "Regulator", "Statute", "Reimbursement window"], [
        ["Texas",      "TDI",   "Rule P-27",              "45 days"],
        ["California", "DFPI",  "Insurance Code § 12413.5", "45 days"],
        ["Florida",    "FLOIR", "Rule 69O-186.008",       "45 days"],
        ["Other",      "ALTA",  "Best Practices Pillar 2", "45 days"],
    ], col_widths=[1.2, 1.0, 2.5, 1.5])
    add_para(doc, "Rules are declarative in src/stateRules.js. Adding a new state = one entry.", italic=True)

    # ---------- 17. Pricing ----------
    doc.add_heading("17. Pricing / business model", level=1)
    add_table(doc, ["Plan", "Monthly", "Escrow accounts", "Reconciliations / mo", "AI diagnostics"], [
        ["STARTER",    "$299",   "3",   "100",    "No"],
        ["GROWTH",     "$799",   "10",  "500",    "Yes"],
        ["ENTERPRISE", "$2,499", "100", "10,000", "Yes"],
    ], col_widths=[1.2, 0.9, 1.5, 1.6, 1.2])
    add_para(doc,
        "Quotas enforced in tenantService.verifyUsageQuotas() before every /reconcile/run call. "
        "Exceeding the monthly cap returns HTTP 402 with code=QUOTA_EXCEEDED. "
        "Billed via Stripe subscriptions, customer object created at signup."
    )

    # ---------- 18. FAQ ----------
    doc.add_heading("18. Frequently asked questions", level=1)
    faqs = [
        ("Why daily instead of monthly?",
         "Regulator requires monthly but the 45-day shortage reimbursement window shrinks with detection delay. Catching a shortage on day 1 gives 44 days to reimburse. On day 30, only 15. Daily also catches fraud fast."),
        ("What data does SmartRecon connect to?",
         "Bank statements in BAI2 format via S3 (automated) or REST upload. Direct Plaid / Open Banking is deferred."),
        ("What if Claude AI is wrong?",
         "The math is deterministic (PostgreSQL GENERATED columns). Claude only explains possible causes. Humans verify."),
        ("How is one tenant prevented from seeing another's data?",
         "PostgreSQL Row-Level Security. Enforced at the database layer, not the app layer. Even a bug in application code cannot leak data across tenants."),
        ("What certifications does SmartRecon have?",
         "None yet. SOC 2 and HIPAA are post-MVP work."),
        ("Can I test the UI without setting up a database?",
         "Yes — click 'Explore in demo mode (no signup)' on the login screen. Fully client-side with canned data."),
        ("What is a BAI2 file?",
         "Bank Administration Institute Standard format for bank statement exchange. Records 01/03/16/49 with 88-line continuations. Every US bank supports it."),
        ("How do I add a new state's rules?",
         "One entry in src/stateRules.js under STATE_RULES. That's it."),
        ("What happens if AWS SES is down?",
         "Reconciliation still completes and rows still land in the database. Only the alert email fails, logged. Users still see the variance on the dashboard."),
        ("Can two admins share the same email at different agencies?",
         "Yes. Emails are unique per tenant, not globally. Login requires the subdomain to disambiguate."),
    ]
    for q, a in faqs:
        p = doc.add_paragraph()
        rq = p.add_run(f"Q: {q}")
        rq.bold = True
        pa = doc.add_paragraph(f"A: {a}")
        pa.paragraph_format.space_after = Pt(10)

    # ---------- Footer ----------
    doc.add_paragraph()
    add_para(doc, "Document owner: SmartRecon engineering", italic=True, size=9)
    add_para(doc, "Contact: yogesh.mehla@gmail.com · tushar888shukla@gmail.com", italic=True, size=9)
    add_para(doc, "Source vendor blueprint: Ali Khoyee (mr.khoyee@gmail.com) — 2026-08-07 emails", italic=True, size=9)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc.save(OUT)
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    build()
