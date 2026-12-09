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
- **Claims**: every claim by status (pending, in progress, completed), with whether ClaimRunner handled it and the outcome. Hover a row for the short story, click for documents, timeline, policy and the full negotiation.
- **Desk**: conversations stay hidden until you track a claim. Then you can follow it, take over from the Settlement Agent, write to the insurer, and sign.
- **Approvals**: Tier 2 and 3 signatures. Type `<claim ID> TWD <amount> approve` to sign.
- **Costs**: monthly ledger (model tokens, staff hours, tools, fees). Saved months feed Analytics. CSV export.
- **Analytics**: recovery, payout ratio before and after adoption, cost against revenue, insurers, guardrails.
- **Billing**: monthly invoices with the 70% baseline, 25% share and caps, and payout reconciliation.
- **Insurers**: scorecards and policy terms.
- **Audit**: every agent, check and person action, plus autonomy level history.
- **Kill switch**: the risk manager can freeze both agents from the header.

## Stack

Next.js 16 (App Router), Tailwind v4, Better Auth (email and password), Drizzle ORM with SQLite, Recharts.
