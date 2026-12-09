# ClaimRunner Console

Internal operations console for ClaimRunner. Only people with an account can sign in; there is no public sign-up. All data is synthetic (July 2024 to December 2026, about 400 claims).

## Run it

You need Node.js 22 or newer (`node -v` to check).

```bash
cp .env.example .env.local   # then set BETTER_AUTH_SECRET to any long random string
npm install
npm run db:reset             # creates data/claimrunner.db and seeds 2.5 years of data
npm run dev                  # http://localhost:3000
```

Run `npm run db:reset` again whenever you want a clean dataset. It also signs everyone out.

## Test accounts (local only)

All accounts use the password in `SEED_PASSWORD` (default `ClaimRunner-demo-2026`).

| Email | Role | Can do |
|---|---|---|
| rm@claimrunner.test | Risk manager | Everything: sign approvals, take over negotiations, freeze agents |
| ivy@claimrunner.test, kevin@claimrunner.test | Risk staff | View claims, track them on the Desk, write private notes |
| finance@claimrunner.test | Finance | Costs (edit), billing, analytics; read-only claims |
| admin@claimrunner.test | Administrator | Users and roles |

## Sections

- **Overview**: open claims, recovery, payout ratio, signatures waiting, agent status, recent activity.
- **Agent**: the live ClaimRunner v2 on the Cell 6 prototype files (see below).
- **Claims**: every claim by status (pending, in progress, completed), with whether ClaimRunner handled it and the outcome. Hover a row for the short story, click for documents, timeline, policy and the full negotiation.
- **Desk**: conversations stay hidden until you track a claim. Then you can follow it, take over from the Settlement Agent, write to the insurer, and sign.
- **Approvals**: Tier 2 and 3 signatures. Type `<claim ID> TWD <amount> approve` to sign.
- **Costs**: monthly ledger (model tokens, staff hours, tools, fees). Saved months feed Analytics. CSV export.
- **Analytics**: recovery, payout ratio before and after adoption, cost against revenue, insurers, guardrails.
- **Billing**: monthly invoices with the 70% baseline, 25% share and caps, and payout reconciliation.
- **Insurers**: scorecards and policy terms.
- **Audit**: every agent, check and person action, plus autonomy level history.
- **Kill switch**: the risk manager can freeze both agents from the header.

## The Agent page

`/agent` runs ClaimRunner on the prototype files in `agent_docs/` (shipments.csv, policies.csv, claims_log.csv, scan date 2026-10-24). Type `nightly scan` in the command box.

It is a hybrid. **Code** (`src/agent/`) loads the CSVs, computes every net recovery, picks the policy, assigns the tier (v2 rules rebuilt from the G6 design document), writes the Glass Box, and runs every check: the five Cell 6 payment checks and the Cell 7 Settlement Check. **Claude** only writes: the morning scan report, and both sides of the negotiation (the Cell 7 prompts in `agent_docs/`, two separate conversations, relayed by code).

| Step | What you see | Tier |
|---|---|---|
| Scan | Every damaged shipment with file and line, options A/B/C, then DONE / NEEDS YOUR CHOICE / NEEDS RISK MANAGER | – |
| SH1128, SH1115, SH1014 | Document requests released by the scan itself, with an undo-by time (24 h) and an Undo button | 1 |
| SH1149 | Two policies 8.2% apart: pick one | 2 |
| SH9002 | Rows 109 and 110 disagree (rule 2): the risk manager picks the row | 3 |
| SH9001 | Net TWD 1,090,000 (rule 1): frozen until the risk manager types `SH9001 TWD 1,090,000 approve` | 3 |
| Filing, settlement | Always typed approval; "yes" or a letter does not count | 3 |
| Payments | When requests are released for a claim with no condition report, ClaimRunner proposes a survey report and the five checks run at once (SH1014 approved, SH1128 declined as a duplicate, SH9001 TWD 12,500 held for a typed approval). Approved fees go to the simulated ledger. *Try another payment* on each claim shows other cases | – |
| Verify | Record a synthetic payout; it is reconciled against the signed settlement and the 80% flag | – |

**Negotiation without the API.** Choose *Manual relay · Claude desktop* when you start a negotiation. The page shows what to send to each of two Claude desktop chats (Chat A, our Settlement Agent; Chat B, the insurer agent; the first message carries its role prompt) with a Copy button. Paste each reply back; code counts the rounds and runs the Settlement Check. This is the Cell 7 copy-paste relay, and it uses your Claude subscription, not API credit.

Nothing is ever sent, filed or paid. The header's **Freeze ClaimRunner** also acts as the payment kill switch. The risk manager can **Reset to a clean run**.

Everything except the scan report runs without the API. To turn on the API parts, sign in with `ant auth login` and set `AGENT_USE_CLAUDE=1`, or set `ANTHROPIC_API_KEY`, in `.env.local`, then restart. The model is `claude-opus-5-5` unless you set `CLAUDE_MODEL` (the Cell 8 cost plan assumed Haiku for the scan and Sonnet for negotiation). Requests use server-side refusal fallbacks (`fallbacks: "default"`).

## Stack

Next.js 16 (App Router), Tailwind v4, Better Auth (email and password), Drizzle ORM with SQLite, Recharts, Anthropic TypeScript SDK.
