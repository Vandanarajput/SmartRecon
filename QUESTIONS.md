# SmartRecon (DJ) — Open Questions

Questions raised during the work that need a human answer. Kept here rather than lost in
chat, so they can be worked through in one sitting.

Each notes **why it matters** and **what changes** depending on the answer. Most are product
or commercial decisions rather than engineering ones — which is exactly why they should not
be settled by whoever writes the code first.

Answered questions move to *Settled* at the bottom, with the answer, so the reasoning is not
lost.

---

## Blocking — these change what gets built

### Q1. Where do the trial balance and book balance actually come from?

The product currently asks the user to type both. But components 1 and 2 come from the
agency's escrow accounting system — Qualia, ResWare, SoftPro, RamQuest are the common ones.

**Why it matters.** Ask an agency where the time goes in a reconciliation. It is not the
arithmetic — that is four numbers and a calculator. It is assembling and validating the
trial balance. If we automate the five-minute part and leave the two-day part manual, the
first demo question will be *"so I still have to produce the trial balance myself?"*

**What changes.** Integration, file import, or manual entry. This single answer decides
whether the product is a system or a calculator, and it shapes the `guaranty_files` and
`journal_entries` work.

---

### Q2. Do target customers receive daily bank files, or monthly statements?

**Why it matters.** The headline claim is *daily* reconciliation, but the regulation is built
around month-end. Daily only means something if the bank sends a daily BAI2. If it does not,
we would be comparing today's live books against a month-old statement and reporting a
variance every day that is not a variance.

**What changes.** Whether "daily" is a real feature or a marketing line, and whether the
scheduler is worth building at all.

---

### Q3. How do BAI2 files reach S3 in the first place?

The source document says files land in an S3 bucket and a Lambda picks them up. It never
says how they get there. Banks generally deliver by **SFTP**, not by writing into someone
else's bucket. The only hint anywhere is one phrase in the day plan: *"S3/SFTP ingestion
Lambda."*

**What changes.** Someone has to build or buy the SFTP-to-S3 hop. Is that in scope, assumed,
or already handled by someone else?

---

### Q4. Who is the buyer?

Section 1.1 says *"title agencies, escrow firms, and underwriters."* An underwriter is a
different customer entirely — they would want oversight *across* their agencies, not a
single-agency dashboard. The tiers span $299 to $2,499 a month, which is a small-office tool
and an enterprise platform.

**What changes.** Nearly every screen. Pick one to start.

---

### Q5. Three states at launch, or fifty?

The scope document covers TX, CA and FL plus an ALTA default. The vendor `package.json`
describes the product as an *"Autonomous 50-State Title Escrow Reconciliation Engine."* The
documents disagree with themselves.

**What changes.** Fifty states means fifty sets of statutory research. That is a legal
project, not an engineering one.

---

## Product decisions

### Q6. What is the actual deliverable at period end?

A dashboard, or a signed affidavit the agency files with the state? The vendor state-rules
file contains certification text and nothing ever renders a document from it.

---

### Q7. Does anyone have the real statutory affidavit form?

The certification wording in the vendor documents — *"Certified under TDI Rule P-27..."* — is
unattributed. Before that appears on a document an agency files with a regulator, it needs
checking against the actual rule text.

**Needs:** someone with access to the real forms, or a compliance contact.

---

### Q8. Can the person who prepares a reconciliation also sign it off?

The affidavit carries two signature lines, *Prepared by* and *Reviewed by*. In trust
accounting these are deliberately different people. If we honour that separation, an Escrow
Officer prepares and an Admin reviews.

**What changes.** More friction in the flow, but it is exactly the control an examiner looks
for.

---

### Q9. Resolution — manual, automatic, or both?

My proposal, not yet confirmed: software detects that the condition is gone (trial and book
agree again, or the bank now reconciles), and a named human attests that it was properly
remediated. An examiner wants a person's sign-off, not an algorithm's.

---

## Commercial decisions

### Q10. Should employees cost money?

Today an agency could add unlimited staff on any plan — the tiers price escrow accounts and
reconciliation volume, not seats. Most SaaS charges per seat. Leaving it as-is is simpler and
a genuine selling point, but it is revenue.

---

### Q11. The Starter tier does not survive its own automation

3 accounts x 31 days = **93 automated runs** against a 100/month cap. The scheduler consumes
93% of the allowance before a human clicks anything — and the human is the one who then gets
blocked, mid-investigation.

**Options:** stop metering automated runs, raise the cap, or have the scheduler stop at a
threshold and leave headroom for people.

---

### Q12. Should the AI gate on Starter actually be enforced?

`ai_diagnostics_enabled` is `false` for Starter in the schema and read by no code, so every
customer would get it free. It is also the main reason to upgrade from $299 to $799.

**Careful:** enforcing it later takes a feature away from existing customers who have been
using it. Decide deliberately, not as a bug fix.

---

### Q13. Should the escrow account cap be enforced?

`max_escrow_accounts` is declared in the schema and read by no code. Same pattern as Q12 —
two of the three pricing levers currently do not exist outside the database.

---

### Q14. What happens to data above the limit on a downgrade?

A Growth customer with 8 escrow accounts downgrades to Starter, which allows 3. They are 5
over.

**Options:** block new accounts but keep the existing ones; make the excess read-only; refuse
the downgrade until they remove some. Must be settled before the downgrade path is written.

---

### Q15. Do longer billing intervals carry a discount?

Monthly, quarterly and yearly are planned. Two months free on an annual plan is a common
shape, but the discount is a commercial decision. The schema supports all three regardless.

---

## Technical decisions

### Q16. Roll our own authentication, or use a hosted provider?

Auth0, Cognito or Clerk would take password storage, reset flows and MFA out of our scope.
Rolling our own is fewer dependencies and more control.

The source documents contradict themselves here: section 5.1 specifies JWTs, the day plan
assigns *"Auth0/Cognito integration."* Neither exists in the vendor code.

**Worth deciding before any of it is written.**

---

## Process

### Q17. When is the demo?

Tomorrow and two weeks are very different builds. Affects how much gets built versus how much
gets polished.

### Q18. When should this be committed and pushed?

Nothing has been committed on the `DJ` branch. Everything so far is working-tree only.

### Q19. Do you want to go back to learning by writing the code yourself?

Parked at your request. The offer stands: I write the tests, you write the implementation,
and when you get stuck you ask for a hint rather than the answer.

---

## Settled

| | Question | Answer |
|---|---|---|
| S1 | Which UI direction? | P4 — guided entry into an editable review, wrapped in P3's account structure with P1's visual language |
| S2 | Which typeface? | IBM Plex Sans and IBM Plex Mono. The display serif was too decorative for a product being sold |
| S3 | Should the final step be a dead-end result page? | No. It hands off to an editable review so nobody restarts to fix a typo |
| S4 | SQLite or PostgreSQL? | PostgreSQL. SQLite has no Row-Level Security, and RLS is how tenant isolation will work |
| S5 | Which documents are authoritative? | The regulation binds; the Scope/WBS is a changeable plan; the vendor code package is the weakest and contains real defects |
| S6 | Build from the existing repo or fresh? | Fresh, on an orphan branch with no shared history |
