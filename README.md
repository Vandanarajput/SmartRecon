# SmartRecon

Multi-tenant SaaS platform for **daily** 3-way escrow reconciliation with AI-powered variance diagnostics.

See [PHASES.md](PHASES.md) for the sprint plan.

## Quick start (local)

```bash
npm install
cp .env.example .env       # then fill in real values
psql $DATABASE_URL -f schema.sql
npm start
```

## Deploy

```bash
npm run deploy:dev    # dev stage
npm run deploy:prod   # production
```

## Structure

```
smartrecon-platform/
├── PHASES.md              # sprint roadmap
├── package.json
├── serverless.yml         # AWS infrastructure
├── schema.sql             # PostgreSQL + RLS
├── src/
│   ├── lambda.js          # serverless-http entry
│   ├── server.js          # Express API
│   ├── kmsSecurity.js     # encryption + audit signatures
│   ├── bai2Parser.js      # bank statement parser
│   ├── stateRules.js      # TX / CA / FL compliance
│   ├── tenantService.js   # signup + Stripe + quotas
│   ├── s3IngestWorker.js  # S3-triggered BAI2 ingest
│   └── dailyRunner.js     # cron-triggered daily reconciliation
└── frontend/              # React SPA
```
