# SmartRecon (DJ) — Development Log

A running record of what was built, what broke and why, and what is currently blocked.
Newest entry at the top.

---

## Current status

**Opens on a work queue, not on an arbitrary account.** The 45-day clock is finally visible
without clicking into anything.

**The trial balance is computed, not typed.** Client files live in the database; their sum
*is* the escrow trial balance, and a negative file balance is caught even when every total
agrees.

- API on `http://localhost:4000`, UI on `http://localhost:5174`
- PostgreSQL 17 local, database `smartrecon`
- 31 tests passing (`cd backend && npm test`)
- Nothing committed

## Open / blocked

> Planned-but-unbuilt features live in [ROADMAP.md](ROADMAP.md). Decisions awaiting a human
> answer live in [QUESTIONS.md](QUESTIONS.md). This section is for things blocking work in
> progress.

**[Open] BAI2 import is a disabled button**
- The statement should arrive *before* the questions, not after. It supplies the bank
  balance and, by matching cleared items against our records, derives deposits in transit
  and outstanding cheques — cutting the five questions to two.
- The matching screen this needs has not been designed.
- The source document requires **both** paths (Module 2.2 S3 trigger, Module 2.3 manual
  upload) and never specifies how files reach S3 in the first place. Banks deliver by SFTP;
  the only hint anywhere is one phrase in the day plan.

**[Open] No period concept**
- A reconciliation belongs to an account *and* a statement date, but the sidebar shows one
  permanent state per account. Needs a period selector and a Needs-attention / Complete
  split.

**[Open] Resolution tracking not built**
- The vendor schema declares a `RESOLVED` status and nothing ever sets it — no workflow, no
  sign-off, no reminder.
- The 45-day reimbursement rule appears nowhere in the source documents at all, only in the
  regulation. Our version is more correct than the spec here.

**[Open] The affidavit is not built**
- Point 3 of the README approach. `mockups/a-worksheet.html` is the intended output.
- The exact statutory form is jurisdiction-specific and needs verifying against real rule
  text — the certification wording in the vendor documents is unattributed.

**[Open] No tests above the service layer**
- The engine has 22 tests. Controllers, repositories and the UI were verified by hand and
  by a browser driver, but nothing automated covers them.

**[Open] Demo date unknown**
- Affects how much gets built versus how much gets polished. Tracked as Q17.

---

## 2026-08-24

### Achieved — overview and first run

Feedback was that the app had no landing page. It opened on whichever account happened to be
first, which answers a question nobody asked. The question someone opens this with is *what
do I have to deal with today*.

- `components/WorkQueue.jsx` — accounts grouped by urgency: **Due soonest**, **Needs
  attention**, **Not yet reconciled**, **Complete**. Every row is clickable.
- `utils.js` → `triageAccounts()` — the grouping and ordering.
- `components/FirstRun.jsx` — what a customer with no accounts sees.
- `components/AddAccountDialog.jsx` — rewritten in plain language after a user could not tell
  what it was asking for.
- Sidebar gained an **Overview** entry; the app now opens there.

**Why this screen exists.** The 45-day reimbursement deadline is the most time-critical thing
in the product, and until now it was only visible by clicking into an account that happened
to have a shortage. With twenty accounts nothing would tell you one was eight days from a
compliance failure. The overview leads with it: *nearest deadline 10d*.

**Deliberately not a dashboard of charts.** Every row is something to act on and leads
somewhere. A graph of accounts by bank would look impressive in a demo and tell nobody to do
anything. The test applied to each element was: does this tell someone to do something?

Ordering follows the domain rather than the alphabet. Anything with a statutory clock is
separated out and sorted by time remaining; everything else that is wrong follows, most
serious first, with a negative client file ranked above any difference between totals.

### Bugs

**[Resolved] The Add-account dialog did not say what it was asking for**
- *What happened:* a user could not tell what the fields meant.
- *Cause:* "Last four digits" never said *of what*. The preview read `Will appear as —`,
  which looks like an error rather than an empty state. "Trust account" is jargon. The
  security note read as a rule with no reason: *"Never enter the full account number."*
- *Fix:* every label states what it wants — "Last 4 digits of the account number". The
  preview shows a greyed example and firms up once typed. The security note now explains
  rather than scolds: four digits are enough to tell accounts apart and useless to anyone
  else, so the full number is never asked for. Escape closes the dialog.
- *Lesson:* the person who writes a label cannot see that it is unclear, because they already
  know what it means.

### Decisions

- **The app opens on the overview, not on an account.** Landing inside one account presumes
  the user already knows which one matters.
- **A work queue, not a dashboard.** No charts, no totals under management, no welcome
  banner. Only things to act on.
- **First run is a separate screen.** A new customer with no accounts has nothing to list and
  nothing to compare; the screen's only job is to explain what the app wants and give one way
  to start.

---

## 2026-08-23

### Achieved — guaranty files

The trial balance was a number someone typed. It is now the sum of the individual client
files, held in the database.

- `guaranty_files` table — one row per client, with balance, open/closed and party name.
- `db/guarantyFile.repository.js`, `controllers/guarantyFile.controller.js`,
  `routes/guarantyFile.routes.js` — list, add, edit, close, reopen, delete.
- `services/complianceCheck.service.js` — **the negative-balance check**.
- `components/GuarantyFiles.jsx` — the files panel, editable in place.
- Guided step 1 no longer asks for the trial balance when files exist; it shows the computed
  figure and the count behind it.
- The review screen shows the trial balance read-only, marked *summed from client files*.
- 9 new tests (31 total, all passing).

**Why this matters more than it looks.** These two accounts total the same $120,000:

```
   Alvarez    50,000        Alvarez    55,000
   Okafor     30,000        Okafor     70,000
   Whitfield  40,000        Whitfield  -5,000   <- a client's money has been spent
   -----------------        -----------------
              120,000                  120,000
```

Every total agrees. Trial against book, trial against bank, book against bank — all three
green. A two-way reconciliation calls it clean, and so did our three-way one until today.
But a negative file balance means one client's disbursement was funded by another client's
money, which is the most common way escrow funds go missing. It is invisible in any total
and visible immediately in the files, which is the entire reason for holding them
individually. New status: `NON_COMPLIANT`, ranked above every other finding.

### Bugs

**[Resolved] Typing a file balance saved the wrong number**
- *What happened:* typing `40000` into a client file left it at `40`.
- *Cause:* the field persisted on every keystroke. Each character fired a PATCH, each
  response reloaded the ledger, and each reload rewrote the field underneath the caret. The
  last request to land won, which was rarely the last one typed.
- *Fix:* `AmountInput` gained an `onCommit` callback that fires on blur. Typing is local;
  saving happens once, when the field is left.
- *Lesson:* persist on commit, not on change. A field that saves per keystroke is racing
  itself.

**[Resolved] Closed files disappeared entirely**
- *What happened:* closing a file removed it from the screen with no way to see or reopen it.
- *Cause:* `summariseAccount` fetched with `openOnly: true`, so closed files never reached
  the UI at all.
- *Fix:* return every file and sum only the open ones. A closed file has been disbursed and
  is no longer a liability, but it is still part of the record.

**[Resolved] The status CHECK constraint rejected `NON_COMPLIANT`**
- *Cause:* `CREATE TABLE IF NOT EXISTS` cannot widen a constraint on a table that already
  exists, so the new status failed to insert.
- *Fix:* an explicit `DROP CONSTRAINT IF EXISTS` / `ADD CONSTRAINT` pair in the schema.
- *Lesson:* idempotent table creation is not idempotent migration. Changing an existing
  table needs its own statement.

### Decisions

- **A negative file outranks every other finding.** It is the most serious thing the system
  can detect and the only one invisible in the totals, so it is reported first. All three
  comparisons are still returned, so nothing is hidden behind it.
- **The trial balance is not accepted from the request once files exist.** A figure that can
  be typed can be typed wrongly. The server computes it and ignores what was sent.
- **Closed files are kept, not deleted.** They are part of the record an examiner may ask
  for; they simply stop counting toward the liability.

---

## 2026-08-21

### Achieved

**Step 1 — project skeleton**
- Created `DJ` as an **orphan** branch: zero shared code and zero shared history with
  `main`. `main` left untouched at `611758c`.
- Folder hierarchy, `.gitignore`, `README.md`, this log.

**Step 2 — backend foundation**
- ESM project, Express, `config/env.js` as the single place environment variables are read,
  `app.js` split from `server.js` so tests can exercise the app without opening a port.

**Steps 3–6 — engine, API, UI, persistence**
- `utils/money.js` — integer cents throughout; inputs capped at two decimal places so the
  conversion is exact.
- `services/reconciliation.service.js` — the three-way comparison.
- `services/varianceDiagnosis.service.js` — maps a mismatch to the regulation's causes.
- 22 tests, all passing.

**PostgreSQL migration and UI rebuild to prototype P4**
- Installed PostgreSQL 17 locally; created database `smartrecon` and role `smartrecon`.
- `db/schema.sql` ported: `escrow_accounts` + `reconciliations`, money as `BIGINT` cents,
  `reconciled_bank_balance_cents` a GENERATED column so the formula cannot drift from the
  engine, `UNIQUE (escrow_account_id, run_date)` so re-running a date updates in place.
- `db/database.js` — pooled `pg` client created lazily, with custom type parsers for INT8
  and DATE.
- `db/account.repository.js` — accounts with their latest reconciliation via
  `LEFT JOIN LATERAL`: one pass, no correlated subquery.
- `utils/asyncHandler.js` — Express 4 does not catch rejected promises from async handlers,
  so every async route is wrapped and controllers need no try/catch.
- Frontend rebuilt as seven components against the real API: guided entry, running rail
  with live 1-vs-2 and 1-vs-3 checks, editable review, worksheet, comparison grid, finding
  panel. IBM Plex Sans/Mono.
- Verified in Chrome: all four account states render; editing a figure in review flips the
  verdict live; saving persists and updates the sidebar; each account holds exactly one row.

### Bugs

**[Resolved] Saving a corrected figure silently wrote a second row under the wrong date**
- *What happened:* editing the book balance in review and saving appeared to succeed — the
  banner said "Reconciliation saved" — but the finding and the sidebar kept showing the old
  figure. The database gained an extra row.
- *Cause:* a timezone shift. `node-postgres` parses a `DATE` column into a JS `Date` at
  **local** midnight. `toISOString()` then converts to UTC, so at UTC+5:30 a statement dated
  `2026-08-31` came back over the API as `2026-08-30`. The frontend loaded that shifted
  date and saved it back, and `ON CONFLICT (escrow_account_id, run_date)` saw a different
  date — so it inserted instead of updating.
- *Fix:* registered a type parser keeping `DATE` as the string Postgres sent
  (`db/database.js`). A calendar date has no time and no zone; routing it through a
  timestamp was the error. Removed the redundant conversion in the mapper and cleared the
  stray rows.
- *Lesson:* never round-trip a `DATE` through `toISOString()`. The bug is invisible in UTC
  and anywhere west of Greenwich, which is exactly why it would have reached production.

**[Resolved] 10,000 untracked files appeared in Source Control**
- *Cause:* `.gitignore` was itself a tracked file. Clearing the orphan branch with
  `git rm -rf .` deleted it, so `node_modules/`, `.env` and Vite's cache stopped being
  ignored.
- *Fix:* removed the stale folders; `.gitignore` is now the first file on the branch.
- *Lesson:* on an orphan branch, `.gitignore` must exist before any `npm install`.

**[Resolved] `rm -rf frontend` failed with "Device or resource busy"**
- *Cause:* three Vite dev servers and three `esbuild` helpers from an earlier session were
  still holding the directory. Stopping the npm wrapper had not stopped its children.
- *Fix:* terminated only the processes under `D:\SmartRecon\frontend`, leaving an unrelated
  project's server on port 3000 alone.
- *Lesson:* killing an `npm run` wrapper does not kill what it spawned.

### Decisions

- **Orphan branch over a normal branch.** `git checkout -b` would have carried every file
  from `main`; the requirement was a clean slate.
- **`routes → controllers → services` layering.** Chosen specifically to prevent the single
  oversized `server.js` the original package accumulated.
- **ES Modules over CommonJS.** Current Node standard, and it matches the React frontend —
  one syntax across the project.
- **No `dotenv`, no `nodemon`, no Jest.** Node covers all three natively:
  `--env-file-if-exists`, `--watch`, `node --test`.
- **Default port 4000.** Ports 3000–3003 are occupied on this machine by unrelated projects.
- **PostgreSQL, not SQLite.** An earlier decision to use `node:sqlite` was reversed. SQLite
  has no Row-Level Security, and RLS is how tenant isolation will work — trading it away to
  avoid a five-minute install was the wrong call.
- **Money as `BIGINT` cents, not `NUMERIC`.** `NUMERIC` is exact too, but arrives in
  JavaScript as a string and every call site would have to convert. Integer cents match the
  engine and parse to a safe `Number`.
- **`reconciled_bank_balance_cents` is a GENERATED column.** The database computes
  statement + transit − outstanding itself, so the formula cannot drift from the engine even
  if a row is written by something other than the API.
- **Re-running a date updates in place.** A reconciliation is a statement of fact about one
  period; correcting a mistyped figure should not leave two contradictory records behind.
- **Internal consistency is checked before the bank.** If trial and book disagree, that is
  the finding and the bank comparison is treated as not yet meaningful — following the
  regulation directly. All three differences are still returned, so nothing is hidden.
- **Three statuses, not two.** `BALANCED`, `BANK_VARIANCE`, `INTERNAL_DISCREPANCY`. The
  third has no equivalent in the original package, which compares only trial against bank
  and therefore cannot represent the case.
- **Preview in the browser, verdict from the server.** The screen recalculates as figures
  are typed so feedback is instant, but that number is never stored and the diagnosis
  wording lives only on the server — no second copy to drift.
- **Guided entry hands off to an editable review, not a summary.** Correcting a mistyped
  figure must never mean starting the reconciliation again.

### Known, not yet a problem

- **The app role owns its tables.** Postgres exempts a table owner from RLS unless
  `FORCE ROW LEVEL SECURITY` is set. Harmless today, but when multi-tenancy lands the schema
  must move to a separate owner role and force RLS, or isolation will silently not apply.
