# SmartRecon

Software for **three-way escrow reconciliation** — the check that title agencies and
escrow firms are required to perform on every escrow bank account.

> **Branch note.** This is the `DJ` branch: a rebuild from the regulation upward.
> It shares no code and no history with `main`.

---

## The problem

A title agency holds other people's money — a buyer's funds sit in the agency's escrow
account until closing. Regulators require the agency to prove, on a regular cycle, that
three *independently prepared* numbers agree:

| # | Balance | Comes from | How it is calculated |
|---|---------|------------|----------------------|
| 1 | Escrow trial balance | Internal accounting | Sum of every open guaranty file's balance |
| 2 | Book balance | Internal accounting | Previous balance + receipts − disbursements |
| 3 | Reconciled bank balance | The bank | Bank statement + deposits in transit − outstanding checks |

If the three disagree, the difference must be investigated and corrected. The purpose is
to surface shortages (intentional or otherwise), unrecorded bank charges, and errors.

**Any shortage must be reimbursed within 45 days of the bank statement date.**

The direction of a mismatch narrows the cause:

| Bank balance **higher** than the other two | Bank balance **lower** than the other two |
|---|---|
| Operating funds mixed into the escrow account | Bank charged fees that were never recorded |
| A deposit landed here that belonged elsewhere | Funds disbursed here but deposited elsewhere |

---

## Approach

*Provisional — being confirmed. See DEVLOG for status.*

1. **A genuine three-way.** All three balances compared, including trial against book.
   A comparison of only trial against bank is a two-way reconciliation and cannot detect
   an error that lives purely inside the agency's own records.
2. **Show the working.** Present the reconciliation as a worksheet — where each number
   came from — and when it is out of balance, name which of the four causes above fits.
3. **Produce the deliverable.** Generate the certification and exception report that is
   actually filed, not just an on-screen figure.
4. **A stack that runs locally.** Node, PostgreSQL, React. No cloud dependency required
   to run or demo it. All SQL is confined to `backend/src/db/`.

---

## Structure

```
backend/
  src/
    config/       environment variables and constants
    db/           database connection, migrations, queries
    middleware/   authentication, tenant context, error handling
    routes/       URL definitions
    controllers/  request in, response out — no business logic
    services/     business logic — no knowledge of HTTP
    utils/        small shared helpers
  tests/

frontend/
  src/
    pages/        one file per screen
    components/   one file per reusable piece
    services/     calls to the backend
    hooks/        shared React logic
    styles/
```

The `routes → controllers → services` split is deliberate. Routes say *which URL*.
Controllers handle *the HTTP part*. Services hold *the reasoning* and know nothing about
requests or responses, which keeps them small and directly testable.

---

## Running it

Prerequisites: Node 20.6+ and PostgreSQL 17. Create the database once:

```bash
psql -U postgres -c "CREATE DATABASE smartrecon"
```

Then two processes:

```bash
# Terminal 1 — API on http://localhost:4000
cd backend
npm install
cp .env.example .env
npm start

# Terminal 2 — UI on http://localhost:5173
cd frontend
npm install
npm run dev
```

Then open <http://localhost:5173>.

```bash
cd backend && npm test     # 31 tests covering the engine
```

Tables and demo accounts are created automatically on first start. `DATABASE_URL` in
`.env` points at the database.

### API

| Method | Path | Purpose |
|--------|------|---------|
| `GET`  | `/health` | Liveness check |
| `GET`  | `/api/v1/accounts` | Every active account with its latest reconciliation |
| `POST` | `/api/v1/accounts` | Create an escrow account |
| `GET`  | `/api/v1/accounts/:id/reconciliations` | One account's history, newest first |
| `GET`  | `/api/v1/accounts/:id/files` | Client files behind the trial balance |
| `POST` | `/api/v1/accounts/:id/files` | Add a client file |
| `PATCH` | `/api/v1/files/:fileId` | Edit, close or reopen a file |
| `DELETE` | `/api/v1/files/:fileId` | Remove a file |
| `POST` | `/api/v1/reconciliations` | Run a reconciliation and store it |
| `GET`  | `/api/v1/reconciliations/:id` | A single stored reconciliation |

---

## Conventions

- One feature, one file. A new feature gets a new file unless that genuinely breaks
  something, in which case the reason is recorded in the DEVLOG.
- Business logic lives in `services/` and stays free of HTTP concerns.
- Secrets never enter the repository. `.env.example` is the tracked template.

---

## See also

- [DEVLOG.md](DEVLOG.md) — what was built, what broke, what is currently blocked
- [ROADMAP.md](ROADMAP.md) — what is planned and not yet built
- [QUESTIONS.md](QUESTIONS.md) — open questions awaiting a decision
