# SmartRecon (DJ) — Roadmap

Planned work that is **not built**. Separate from [DEVLOG.md](DEVLOG.md), which records what
happened and what is currently blocking.

Each item notes what the source documents say about it, so it is clear what is specified
versus what we are deciding ourselves.

Decisions still needed from a human are collected in [QUESTIONS.md](QUESTIONS.md).

---

## 1. Authentication — sign in / sign out

**Not built.** There is no login screen, no session, no sign-out. The app is single-user
and anyone reaching the URL sees everything.

**Needs**
- `users` table — email, password hash (bcrypt or argon2), role, tenant
- `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
- Session or JWT, and middleware rejecting unauthenticated requests
- Sign-in page; account menu with sign-out in the top bar
- Password reset (can follow later)

**What the source documents say**
- §5.1 requires `saasTenantMiddleware` to extract **JWTs**.
- The day plan instead assigns Engineer 2 *"Auth0/Cognito integration"*.
- The two contradict each other, and neither appears in the vendor code.
- The vendor package has a signup endpoint and **no login endpoint at all** — an account
  could be created and never used.

**Open question:** roll our own JWT, or use a hosted provider (Auth0/Cognito/Clerk)? Hosted
removes password storage, reset flows and MFA from our scope. Worth deciding before writing
any of it.

---

## 2. Multi-user and multi-tenancy

**Not built.** This is the largest item and the one that most changes the shape of the
database.

### The model

One correction on the framing first, because it matters for the design. **We are the
seller.** A title or escrow agency is the customer:

```
SmartRecon                    ← the software (us)
  └── Acme Title Company      ← a TENANT: one paying customer, one subscription
        ├── Priya   ADMIN     ← USERS inside that tenant
        ├── Sam     ESCROW_OFFICER
        └── Dev     AUDITOR_READONLY
```

So there are two levels: the **tenant** (the agency, who pays) and its **users** (the
employees, who log in). Every escrow account, reconciliation and statement belongs to
exactly one tenant. Acme must never see Bravo Title's data under any circumstances — this
is client money, and a leak is not a bug, it is a lawsuit.

### How an agency actually onboards its staff

```
1  Priya signs up  ->  tenant "Acme Title Company" created, Priya is ADMIN
2  Settings > Team > Invite  ->  sam@acmetitle.com, role Escrow Officer
3  Sam receives an email, follows the link, sets a password
4  Sam signs in and sees Acme's escrow accounts, and no other agency's
5  Sam runs reconciliations. No billing, no user management, no deletions.
```

Adding an employee is an invite, not a new subscription. Under the current tiers users
cost nothing — pricing is per escrow account and per reconciliation, not per seat.

### Roles and permissions

The vendor schema proposes three roles, which is a sensible starting set.

| | ADMIN | ESCROW_OFFICER | AUDITOR_READONLY |
|---|:--:|:--:|:--:|
| View accounts and reconciliations | yes | yes | yes |
| Run or edit a reconciliation | yes | yes | — |
| Import a bank statement | yes | yes | — |
| Export the affidavit | yes | yes | yes |
| Add or remove escrow accounts | yes | — | — |
| Invite or remove users | yes | — | — |
| Billing, invoices, change plan | yes | — | — |

`AUDITOR_READONLY` exists so an external auditor or a state examiner can be given a login
that sees everything and changes nothing — better than emailing spreadsheets, and it leaves
an access trail.

**Open question — separation of duties.** The affidavit carries two signature lines,
*Prepared by* and *Reviewed by*. In trust accounting the person who prepares a
reconciliation is generally not the one who approves it. If we honour that, an Escrow
Officer prepares and an Admin reviews, and the sign-off permission moves out of the
Escrow Officer row above. More friction, but it is the kind of control an examiner looks
for. Commercial and compliance decision, not an engineering one.

### How isolation works

Every tenant-owned table gets a `tenant_id`. On each request, after the token is verified,
the connection sets `app.current_tenant_id`, and PostgreSQL Row-Level Security filters every
query automatically — enforced by the database rather than by application code someone might
forget to write.

### Two traps to avoid

1. **A table owner bypasses RLS.** Postgres exempts the role that owns the tables unless
   `FORCE ROW LEVEL SECURITY` is set. Our app role currently owns its tables, so RLS would
   silently do nothing. The schema needs a separate owner role before this lands.
2. **`SET LOCAL` outside a transaction does nothing.** The tenant context must be set inside
   an explicit `BEGIN`, or the policies see no tenant and the filter never applies.

Both were live defects in the vendor code.

**What the source documents say**
- §1.2 and Module 1.2 specify RLS with `app.current_tenant_id`.
- Definition of Done criterion #1 is tenant isolation — the top acceptance criterion.
- There is no test for it anywhere in the vendor package.

**Must ship with:** an automated test proving tenant A's token cannot read tenant B's rows.
Write the test before the feature.

---

## 3. Email — verification, transactional, notifications

**Not built, and absent from the source documents entirely.** No mention of sending email
anywhere: no SES, no SendGrid, no notification requirement, and nothing in the Definition of
Done. The `serverless.yml` IAM block grants KMS and S3 permissions only.

### Three separate needs

**Verification** — proving an address is real and belongs to the person.
- Signup: a confirm-your-email link.
- Invites: the invite link *is* the verification. Sam received it, so the address works.

**Transactional** — the product does not function without these.
- Invite links, password reset, email-change confirmation.
- Blocking: no invites means no employees can be added; no reset means a locked-out user
  stays locked out.

**Notifications** — telling people something happened.
- A variance or shortage was detected.
- The 45-day reimbursement deadline is approaching.
- A payment failed, or a subscription lapsed.

### Not an integration

There is no linking of Gmail or Outlook accounts and no OAuth into anyone's mailbox. We
verify the address and send to it; it arrives in whatever mailbox the recipient uses.

### Deliverability is the real work

A sending domain with **SPF, DKIM and DMARC** records, plus a reputable provider (SES,
Postmark, Resend). Without these, mail goes to spam.

This matters more here than in most products. If *"short $500.00, 10 days to reimburse"*
lands in junk, the customer misses a **statutory deadline**. That is a regulatory failure
caused by our infrastructure, not a missed marketing email.

### Why this is not optional

The product's headline claim is **daily rather than monthly** reconciliation. Running daily
only helps if someone is told quickly. Detecting a shortage on day 2 and leaving it in a
dashboard nobody opens is no better than finding it on day 32. **Notifications are what
makes "daily" worth paying for.**

### Design decisions to make before building

- **Stay silent when nothing is wrong.** Balanced accounts produce no email, or roll into a
  weekly digest.
- **Escalate against the clock.** Shortage detected, then 30 / 14 / 7 / 1 days remaining.
  Nothing in between.
- **Route by role.** Admin receives billing and everything; Escrow Officer receives their own
  accounts; Auditor receives nothing unless they opt in.
- **Allow opt-out**, or recipients will mark the sender as spam and nobody receives anything.
- **Log every send.** For compliance, being able to prove the agency *was* notified is worth
  having in the audit trail.

**Depends on:** authentication (item 1) for addresses and roles; multi-tenancy (item 2) for
routing.

## 4. Payment gateway, subscription lifecycle and billing data

**Not built.** No Stripe integration of any kind.

### One database, many tables

Billing state must not live in a single wide table. It is several different kinds of fact —
a catalogue, a current state, a history, a ledger — and each wants its own shape.

Separate *databases* would be the wrong answer: no transactions across them, no joins, and
manual synchronisation. One PostgreSQL database with properly separated tables gives the
same clarity with none of that cost.

| Table | Holds | Why it is its own table |
|---|---|---|
| `subscription_plans` | The catalogue: Starter / Growth / Enterprise and their limits | Changes rarely; referenced by everything |
| `plan_prices` | One row per plan x interval — monthly, quarterly, yearly | One plan has several prices; three price columns on one row would not survive a fourth interval |
| `subscriptions` | What a tenant has **now**: plan, interval, status, period start and end | Fast lookup on every request; exactly one current row per tenant |
| `subscription_events` | Every change: created, upgraded, downgraded, cancelled, renewed, lapsed | Current state answers "what are they on"; history answers "how did they get here" — an auditor asks the second |
| `invoices` | One per billing cycle: amount, period, status | The document a customer receives and keeps |
| `payments` | Each attempt against an invoice: succeeded, failed, retried | One invoice can have several attempts; a failed card is not a failed invoice |
| `payment_methods` | Reference to the card Stripe holds: token, brand, last4, expiry | A tenant can hold several cards with one default. **Never the card number** |
| `usage_records` | Metered consumption per tenant per period | Written constantly, read in aggregate — different access pattern from everything above |
| `notification_log` | Every reminder sent, to whom, when | Proof the customer was told, for disputes and for compliance |

### Duration and renewal

`subscriptions` carries the lifecycle:

- `current_period_start`, `current_period_end` — when this paid period runs to
- `interval` — monthly, quarterly or yearly
- `status` — trialing, active, past_due, canceled, unpaid
- `cancel_at_period_end` — cancelled but still has paid time remaining
- `auto_renew` — whether it recurs

**Stripe is the source of truth; our tables are a mirror kept in sync by webhooks.** When
the two disagree, Stripe wins. Without that rule you get the worst class of billing bug:
believing someone has paid when they have not, or cutting off someone who has.

### Reminders

| Trigger | When |
|---|---|
| Renewal approaching | 7 days before period end |
| Card expiring | 30 days before expiry |
| Payment failed | Immediately, then on each retry |
| Trial ending | 3 days before |
| Approaching quota | At 80% and at 100% |
| Cancellation confirmed | Immediately, stating the exact date access changes |

Every reminder should say **what is lost and when**. Downgrading Growth to Starter means
losing AI diagnostics, dropping from 10 escrow accounts to 3, and from 500 reconciliations a
month to 100.

**Open question — what happens to data above the new limit?** A tenant on Growth with 8
accounts who downgrades to Starter is over the cap by 5. Block new accounts but keep the
existing ones? Make the excess read-only? Refuse the downgrade until they remove some? This
is a product decision and it must be settled before the downgrade path is written.

### Billing intervals

Monthly, quarterly and yearly. Longer commitments conventionally carry a discount — two
months free on an annual plan is a common shape — but that is a commercial decision. The
schema must support all three regardless, which is why `plan_prices` is separate from
`subscription_plans`.

### Security

**Card data never enters our database.** Stripe tokenises it; we store the token plus brand,
last4 and expiry for display. This keeps us in PCI-DSS SAQ-A, the simplest self-assessment
tier. The moment card data touches our systems the compliance burden multiplies.

What we *do* have to protect:

- **Escrow account numbers** — encrypted at rest with AWS KMS envelope encryption
  (`account_number_encrypted` in the source schema). Note the vendor implementation fell back
  to base64 when KMS failed, which is not encryption at all — a failure must throw, never
  degrade silently.
- **Everything in transit** — TLS, no exceptions.
- **Secrets** — in a secret manager, never in a committed file.
- **Logs** — never log a token, a secret or a full account number.

Two things that are easy to miss and expensive to get wrong:

1. **Verify webhook signatures.** Stripe signs every webhook. Without verification, anyone
   who finds the endpoint can POST "payment succeeded" and get a free subscription.
2. **Make webhook handling idempotent.** Stripe may deliver the same event more than once.
   A unique constraint on the event id prevents double-crediting.

Every billing change should also land in the audit log: who changed the plan, when, from
what to what.

### What the source documents say

- Section 1.2, Module 4.1 and the day plan all require Stripe, including webhooks.
- The vendor code creates a Stripe **customer** and never a **subscription** — a customer is
  only a contact record; the subscription is what charges a card. So
  `stripe_subscription_id` could never be filled and **the platform could not take money**.
- No webhook endpoint exists anywhere in the package.
- No billing interval, no renewal handling, no reminders, no invoices, no payment history.
- Budgeted as *one file, one engineer, one day* (section 4, Day 6). Against the table above,
  that is not a serious estimate.

---

## 5. Rates / subscription page

**Not built.** No pricing page, no plan selector, no upgrade path. Every signup would land
on the cheapest tier with no way to change it.

**The tiers** — defined in the vendor `schema.sql` and nowhere else:

| | Starter | Growth | Enterprise |
|---|---|---|---|
| Price | $299/mo | $799/mo | $2,499/mo |
| Escrow accounts | 3 | 10 | 100 |
| Reconciliations/month | 100 | 500 | 10,000 |
| AI diagnostics | off | on | on |

### Two separate surfaces, for two different moments

**1. Public pricing page** — before signup, visible to anyone. Three tiers side by side with
a *Choose plan* action. This is where a prospective customer decides to buy.

**2. In-app billing screen** — after signup, behind login, **ADMIN only**. Shows the current
plan, usage against each quota, invoices, and the upgrade path:

```
Plan     Growth - $799/month
Renews   1 Sep 2026
Usage    Reconciliations   340 / 500
         Escrow accounts     6 / 10
         AI diagnostics    included
                                      [ Upgrade ]
```

The second is the one commonly forgotten. It is where a customer discovers they are near a
limit, and where the upgrade actually happens. Non-admin users should not see invoices or be
able to change the plan.

**Also needs**
- Plan selection at signup
- Quota enforcement — currently only the reconciliation count is checked; the account cap
  and the AI switch are declared in the schema and read by no code

**Open question — should users cost money?** Today an agency can add unlimited employees on
any plan, because the tiers price escrow accounts and reconciliation volume, not seats. Most
SaaS charges per seat. Leaving it as-is is simpler and a genuine selling point, but it is a
revenue decision.

**Two problems to decide before building**
1. **Only one of three limits is enforced.** A Starter customer can create unlimited
   accounts and gets the AI feature they are not paying for — and AI is the main reason to
   upgrade from $299 to $799.
2. **The Starter tier does not survive its own automation.** 3 accounts × 31 days = 93
   automated runs against a 100/month cap. The robot consumes 93% of the allowance before a
   human clicks anything, and the human is the one who gets blocked. Either stop metering
   automated runs, raise the cap, or have the scheduler yield below a threshold.

**What the source documents say**
- §5.2 lists what the UI contains — jurisdiction picker, balance inputs, execution trigger,
  compliance display, AI analysis. **No pricing or billing screen.**
- The Definition of Done contains no billing criterion at all, so nothing in the vendor
  process would ever catch that the product cannot charge anyone.

---

## 6. Finish the backend

The current build is one complete vertical slice — enter three balances, get a correct
verdict, store it, retrieve it. Everything either side of that path is a stub.

### Data the product should compute, not ask for

| Table | Turns this input into a computed figure | Status |
|---|---|---|
| `guaranty_files` | **Trial balance** — sum of open file balances | **Done** (2026-08-23) |
| `journal_entries` | **Book balance** — opening + receipts − disbursements | Not built |

`guaranty_files` is done: the trial balance is computed from the individual client files, and
a negative file balance is caught even when every total agrees.

`journal_entries` is the same idea applied to component 2. The book balance is still typed,
so it can still be typed wrongly — and until it is derived from the receipts and
disbursements journals, the independence the regulation asks for between components 1 and 2
is a matter of trust rather than construction.

### Statement ingestion

| Table | Holds |
|---|---|
| `statements` | One imported BAI2 per account per period |
| `statement_transactions` | The parsed lines |
| `reconciliation_items` | Matched and unmatched items → deposits in transit, outstanding cheques |

Plus the two ingestion paths the source document requires: the S3-triggered worker
(Module 2.2) and the manual upload endpoint (Module 2.3). Neither document explains how
files reach S3 in the first place — banks deliver by SFTP, and only one phrase in the day
plan hints at it. **Unresolved.**

### Also outstanding

- `audit_log` — signed record of every action, for the examiner
- Period concept — a reconciliation belongs to an account *and* a statement date
- Resolution workflow — the vendor schema declares `RESOLVED` and nothing sets it
- Affidavit generation — `mockups/a-worksheet.html` is the intended output
- Tests above the service layer — controllers, repositories, routes
- Deployment

---

## Suggested order

Each step is usable on its own, and each unlocks the next.

| | Why here |
|---|---|
| ~~1. `guaranty_files`~~ | **Done** — trial balance is computed from client files |
| 2. Auth | Everything below needs to know who is asking |
| 3. Multi-tenancy + isolation test | Do it right after auth, while the surface is still small |
| 4. Email — transactional | Invites and password reset are blocking without it |
| 5. BAI2 ingestion + matching | Completes the automation story |
| 6. Email — notifications | What makes "daily" worth paying for |
| 7. Affidavit | The deliverable an examiner receives |
| 8. Subscriptions and billing | Needs tenants to exist first |
| 9. Deployment | Last |

Billing sits late deliberately — it depends on tenants, and it is the item most likely to
change once someone decides the commercial questions above.
