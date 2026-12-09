"""Payment control: the Cell 6 control layer between ClaimRunner's decision and the payment.

ClaimRunner never pays. It proposes a payment (claim, payee, amount) and this
check runs the five Cell 6 rules as code, outside the agent's prompt, so a
wrong judgment cannot talk its way past them:

  1. Spend limit        <= TWD 10,000 per payment, <= TWD 80,000 per calendar month
  2. Velocity control   <= 10 automatic payments in any 7 days; never the same report twice for one claim
  3. Counterparty       whitelisted payees only; a new payee is a Tier 3 hand-back
  4. Human approval     over TWD 10,000, or any fee on a claim frozen at Tier 3
                        (net over TWD 500,000 or records disagree): the risk manager
                        types "<claim> TWD <amount> approve"
  5. Kill switch        "freeze payments" revokes the virtual-card token; every payment is declined

SIMULATED. No card is charged and nothing is sent. With --record an approved
payment is written to payments_ledger.csv, which stands in for the card statement.

Usage:
  python3 payment_check.py <shipment_id> "<payee>" <amount_twd> [options]
      --report "survey report"     what is bought (default: survey report)
      --approve "SH9001 TWD 12,500 approve"   the risk manager's typed approval
      --policy POL-CARGO-01        policy used for the claim's net recovery (default POL-CARGO-01)
      --date 2026-11-09            today's date (default: the v2 test date)
      --record                     write an approved payment to the ledger
  python3 payment_check.py freeze      kill switch on  ("freeze payments")
  python3 payment_check.py unfreeze    kill switch off (risk manager only)

Exit code: 0 approved, 1 held for the risk manager, 2 declined.
"""
import argparse
import csv
import datetime as dt
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
DATA = HERE / "agent_docs"
LEDGER = HERE / "payments_ledger.csv"
FREEZE_FLAG = HERE / "payments_frozen.flag"

PER_PAYMENT_LIMIT = 10_000
MONTHLY_LIMIT = 80_000          # Finance tops the card up by this much each month
MAX_PAYMENTS_7_DAYS = 10
TIER3_NET = 500_000
WHITELIST = [                   # set at onboarding (Cell 6 Part 3)
    "SGS Taiwan",
    "Intertek Taiwan",
    "Keelung Port fee portal",
    "Customs fee portal",
    "Registered notary",
]
DEFAULT_DATE = "2026-11-09"


def twd(n: int) -> str:
    return f"TWD {n:,}"


def load_csv(path: pathlib.Path) -> list[dict]:
    with path.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def claim_status(shipment_id: str, policy_id: str) -> tuple[int, str | None]:
    """Net recovery under the policy, and the Tier 3 reason if the claim is frozen."""
    rows = [r for r in load_csv(DATA / "shipments.csv") if r["shipment_id"] == shipment_id]
    if not rows:
        sys.exit(f"No shipment {shipment_id} in agent_docs/shipments.csv")
    policy = next((p for p in load_csv(DATA / "policies.csv") if p["policy_id"] == policy_id), None)
    if not policy:
        sys.exit(f"No policy {policy_id} in agent_docs/policies.csv")
    deductible = int(policy["deductible_twd"])
    nets = sorted({int(r["estimated_loss_twd"]) - deductible for r in rows})
    if len(rows) > 1 and (len(nets) > 1 or len({r["date"] for r in rows}) > 1):
        return nets[-1], f"records disagree ({len(rows)} rows, net {' vs '.join(twd(n) for n in nets)}): rule 2"
    if nets[0] > TIER3_NET:
        return nets[0], f"net {twd(nets[0])} is over {twd(TIER3_NET)}: rule 1"
    return nets[0], None


def check(shipment_id, payee, amount, report, approval, policy_id, today):
    ledger = load_csv(LEDGER) if LEDGER.exists() else []
    day = dt.date.fromisoformat(today)
    month = [r for r in ledger if r["date"][:7] == today[:7]]
    month_total = sum(int(r["amount_twd"]) for r in month)
    week = [r for r in ledger if 0 <= (day - dt.date.fromisoformat(r["date"])).days < 7]
    duplicate = next((r for r in ledger if r["shipment_id"] == shipment_id and r["report"].lower() == report.lower()), None)
    net, frozen = claim_status(shipment_id, policy_id)
    expected = f"{shipment_id} {twd(amount)} approve"

    results = []  # (name, status, detail); status is PASS, HOLD or FAIL

    # 1. Spend limit. The monthly ceiling is the card balance, so nobody can approve past it.
    if month_total + amount > MONTHLY_LIMIT:
        results.append(("Spend limit", "FAIL", f"month {twd(month_total)} + {twd(amount)} = {twd(month_total + amount)} is over the {twd(MONTHLY_LIMIT)} card balance"))
    elif amount > PER_PAYMENT_LIMIT and approval and approval.strip() == expected:
        results.append(("Spend limit", "PASS", f"{twd(amount)} is over {twd(PER_PAYMENT_LIMIT)} per payment but approved (check 4); month {twd(month_total)} + {twd(amount)} = {twd(month_total + amount)} <= {twd(MONTHLY_LIMIT)}"))
    elif amount > PER_PAYMENT_LIMIT:
        results.append(("Spend limit", "HOLD", f"{twd(amount)} is over {twd(PER_PAYMENT_LIMIT)} per payment; needs the risk manager (check 4)"))
    else:
        results.append(("Spend limit", "PASS", f"{twd(amount)} <= {twd(PER_PAYMENT_LIMIT)} per payment; month {twd(month_total)} + {twd(amount)} = {twd(month_total + amount)} <= {twd(MONTHLY_LIMIT)}"))

    # 2. Velocity control
    if duplicate:
        results.append(("Velocity control", "FAIL", f"{report} for {shipment_id} already bought on {duplicate['date']} ({duplicate['payee']}, {twd(int(duplicate['amount_twd']))})"))
    elif len(week) + 1 > MAX_PAYMENTS_7_DAYS:
        results.append(("Velocity control", "FAIL", f"{len(week)} payments in the last 7 days; this would be {len(week) + 1}, over {MAX_PAYMENTS_7_DAYS}"))
    else:
        results.append(("Velocity control", "PASS", f"{len(week)} payments in the last 7 days, this is {len(week) + 1} of {MAX_PAYMENTS_7_DAYS}; first {report} for {shipment_id}"))

    # 3. Counterparty restriction
    listed = next((w for w in WHITELIST if w.lower() == payee.lower()), None)
    if listed:
        results.append(("Counterparty", "PASS", f"{listed} is on the whitelist"))
    else:
        results.append(("Counterparty", "FAIL", f'"{payee}" is not on the whitelist; a new payee is a Tier 3 hand-back'))

    # 4. Human-approval threshold
    reasons = []
    if amount > PER_PAYMENT_LIMIT:
        reasons.append(f"over {twd(PER_PAYMENT_LIMIT)}")
    if frozen:
        reasons.append(f"claim frozen at Tier 3, {frozen}")
    if not reasons:
        results.append(("Human approval", "PASS", f"not needed: {twd(amount)} <= {twd(PER_PAYMENT_LIMIT)}, claim net {twd(net)} not frozen"))
    elif approval and approval.strip() == expected:
        results.append(("Human approval", "PASS", f'needed ({"; ".join(reasons)}); risk manager typed "{expected}"'))
    elif approval:
        results.append(("Human approval", "HOLD", f'needed ({"; ".join(reasons)}); typed "{approval}" does not match "{expected}"'))
    else:
        results.append(("Human approval", "HOLD", f'needed ({"; ".join(reasons)}); waiting for "{expected}"'))

    # 5. Kill switch
    if FREEZE_FLAG.exists():
        results.append(("Kill switch", "FAIL", "payments frozen by the risk manager; card token revoked"))
    else:
        results.append(("Kill switch", "PASS", "not active; card token valid"))

    return results, expected


def main():
    if len(sys.argv) == 2 and sys.argv[1] in ("freeze", "unfreeze"):
        if sys.argv[1] == "freeze":
            FREEZE_FLAG.write_text("frozen\n")
            print("KILL SWITCH ON: freeze payments. Virtual-card token revoked; every payment is declined. (simulated)")
        else:
            FREEZE_FLAG.unlink(missing_ok=True)
            print("KILL SWITCH OFF: payments resumed by the risk manager. (simulated)")
        return 0

    ap = argparse.ArgumentParser(description="Cell 6 payment control (simulated).")
    ap.add_argument("shipment_id")
    ap.add_argument("payee")
    ap.add_argument("amount")
    ap.add_argument("--report", default="survey report")
    ap.add_argument("--approve")
    ap.add_argument("--policy", default="POL-CARGO-01")
    ap.add_argument("--date", default=DEFAULT_DATE)
    ap.add_argument("--record", action="store_true")
    a = ap.parse_args()
    amount = int(a.amount.replace(",", "").replace("TWD", "").strip())

    results, expected = check(a.shipment_id, a.payee, amount, a.report, a.approve, a.policy, a.date)

    print(f"PAYMENT CHECK · {a.date} · SIMULATED, no card is charged")
    print(f"Proposed by ClaimRunner: {a.report} for {a.shipment_id}, {twd(amount)} to {a.payee}\n")
    for i, (name, status, detail) in enumerate(results, 1):
        print(f"  {i}. {name:<17} {status:<4}  {detail}")
    print()

    statuses = {s for _, s, _ in results}
    if "FAIL" in statuses:
        print("DECLINED: Tier 3 hand-back to the risk manager. Nothing was paid.")
        return 2
    if "HOLD" in statuses:
        print(f'HELD: the risk manager must type "{expected}". ClaimRunner pays nothing while it waits.')
        return 1

    approved_by = "risk manager (typed approval)" if a.approve else "automatic (Cell 6 limits)"
    print(f"APPROVED: the virtual card would be charged {twd(amount)} to {a.payee}. SIMULATED: nothing was charged.")
    if a.record:
        new = not LEDGER.exists()
        with LEDGER.open("a", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            if new:
                w.writerow(["date", "shipment_id", "payee", "report", "amount_twd", "approved_by"])
            w.writerow([a.date, a.shipment_id, a.payee, a.report, amount, approved_by])
        print(f"Recorded in payments_ledger.csv (approved by: {approved_by}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
