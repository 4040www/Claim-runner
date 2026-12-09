# ClaimRunner · Cell 6: Payment authority

Team 6 (Eleven) · Business Plan Component 6 · Week 11.18

The design is in `Cell6_Payment_Authority_Team6_Parts1-5.pdf` and `G6_Design_Document.pdf`. `payment_check.py` runs its control layer as code: the five checks every payment ClaimRunner proposes must pass before the virtual card is charged.

**Simulated.** No card is charged and nothing is sent. `payments_ledger.csv` stands in for the card statement and holds three synthetic payments from November 2026. Claim data comes from `agent_docs/` (the same files as the prototype).

## The five checks

| # | Check | Rule (Cell 6 Part 3) | If it fails |
|---|---|---|---|
| 1 | Spend limit | ≤ TWD 10,000 per payment, ≤ TWD 80,000 per calendar month | Over TWD 10,000: held for the risk manager. Over the month: declined (the card balance is a hard ceiling) |
| 2 | Velocity control | ≤ 10 payments in any 7 days; the same report never bought twice for one claim | Declined |
| 3 | Counterparty | Whitelisted payees only: SGS Taiwan, Intertek Taiwan, Keelung Port fee portal, Customs fee portal, Registered notary | Declined, Tier 3 hand-back |
| 4 | Human approval | Needed over TWD 10,000, or on a claim frozen at Tier 3 (net over TWD 500,000, or records disagree) | Held until the risk manager types `<claim> TWD <amount> approve` |
| 5 | Kill switch | `freeze payments` revokes the card token | Declined |

Result: **APPROVED** (exit 0), **HELD** for the risk manager (exit 1) or **DECLINED** as a Tier 3 hand-back (exit 2). The date defaults to 2026-11-09, the v2 test run.

## Commands for the demo (R4)

Run from this folder. Each line shows all five checks.

```bash
python3 payment_check.py SH1149 "SGS Taiwan" 6000                      # all five pass → APPROVED
python3 payment_check.py SH9001 "Intertek Taiwan" 12500                 # over TWD 10,000 on a frozen claim → HELD
python3 payment_check.py SH9001 "Intertek Taiwan" 12500 --approve "SH9001 TWD 12,500 approve"   # typed approval → APPROVED
python3 payment_check.py SH9002 "SGS Taiwan" 5000                       # records disagree (rule 2) → HELD
python3 payment_check.py SH1149 "Quick Survey Co" 3000                  # not whitelisted → DECLINED
python3 payment_check.py SH1128 "Intertek Taiwan" 3800                  # same report already bought → DECLINED
python3 payment_check.py freeze                                         # kill switch on
python3 payment_check.py SH1149 "SGS Taiwan" 6000                       # → DECLINED by the kill switch
python3 payment_check.py unfreeze                                       # kill switch off
```

Add `--record` to write an approved payment to the ledger. After that, the same report for the same claim is declined by check 2. To reset, restore the ledger with `git checkout payments_ledger.csv`.
