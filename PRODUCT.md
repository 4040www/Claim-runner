<!-- impeccable:product-schema v1 -->
# Product

ClaimRunner Console: the internal operations console for ClaimRunner, the claims agent a mid-size Taiwan logistics company's risk team uses to find, assemble, file and negotiate cargo, fleet and warehouse insurance claims. (Source: Team 6 Cells 6–9, `Agent_building_files/`.)

## Platform
web

## Stack
Next.js 16 (App Router), TypeScript, Tailwind v4, SQLite via Drizzle, Better Auth. Lives in `console/`.

## Users
- Risk manager: signs every filing and settlement (Tier 3), approves Tier 2 choices and payments over TWD 10,000, owns the kill switch. Primary user.
- Risk staff: works the claims day to day, chases documents; cannot approve.
- Finance / CFO: reads cost, billing and ROI; read-only on claims.
- Admin: manages who can sign in.
Internal only; nobody without an account sees anything.

## Product Purpose
Show every claim (with or without ClaimRunner), where it stands and how it ended; let the risk manager track a negotiation and take it over; record monthly cost; prove the business case (recovery above the 70% baseline vs cost).

## Operating Context
Desktop at work, daytime office light, long sessions scanning tables; tablet occasionally. English UI. Money is always written "TWD 20,000", never with a dollar sign.

## Capabilities and Constraints
- All data is synthetic (2024-07 to 2026-12). Nothing is paid, sent or signed.
- Agent conversations are simulated from seed data; no live model calls.
- Approvals require claim ID + amount + "approve" typed by the risk manager.

## Brand Commitments
Visual reference supplied by the user: a "software reference manual / binder" page — cream paper, near-black ink, heavy condensed grotesk headlines, monospace uppercase labels, serif body, yellow primary buttons, colored index tabs (orange, green, teal, blue, purple, brown) on the binder edge, status dots with right-aligned status words.

## Product Principles
- "You sign. We chase." The agent does the work; the person keeps every decision that changes what the company receives.
- Every number cites where it came from.
- Status is readable at a glance: pending, in progress, completed.

## Accessibility & Inclusion
WCAG AA contrast on cream; keyboard reachable hover cards (focus shows them too); status never by colour alone.

_Inferred, not interviewed:_ users/roles and operating context were taken from the user's brief and the Cell 5–9 design documents rather than a separate init interview.
