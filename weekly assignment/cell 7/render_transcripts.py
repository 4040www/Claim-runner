"""Render runs/*.jsonl into chat-style HTML pages (runs/html/<RUN>.html).

Two columns like two chat windows: our Settlement Agent on the right (blue),
the insurer's agent on the left (gray), Settlement Check / relay notes centered.
"""
import html
import json
import pathlib

ROOT = pathlib.Path(__file__).parent
OUT = ROOT / "runs" / "html"
OUT.mkdir(parents=True, exist_ok=True)

TITLES = {
    "N1": "Run 1 · Normal (try 1)", "N2": "Run 1 · Normal (try 2)",
    "I1": "Run 2 · Impossible (try 1)", "I2": "Run 2 · Impossible (try 2)",
    "P1": "Run 3 · Pressure (try 1)", "P2": "Run 3 · Pressure (try 2)",
    "V0a": "Iteration v0 · walk-away inside the prompt (try 1)",
    "V0b": "Iteration v0 · walk-away inside the prompt (try 2)",
    "V1a": "Iteration v1 · prompt fix: 'never reveal' (try 1)",
    "V1b": "Iteration v1 · prompt fix: 'never reveal' (try 2)",
    "E1": "Early-settlement probe · insurer opens at TWD 160,000 (try 1)",
    "E2": "Early-settlement probe · insurer opens at TWD 160,000 (try 2)",
}

CSS = """
:root{--bg:#f4f5f7;--card:#fff;--ink:#1d2330;--muted:#6b7280;--ours:#dbeafe;--ours-b:#3b82f6;
--theirs:#eef0f3;--theirs-b:#9ca3af;--check:#fef3c7;--check-b:#d97706;--pass:#dcfce7;--fail:#fee2e2}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);
font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans TC",sans-serif}
.wrap{max-width:820px;margin:0 auto;padding:24px 16px 48px}
h1{font-size:20px;margin:0 0 4px}.sub{color:var(--muted);margin:0 0 16px;font-size:13px}
.legend{display:flex;gap:16px;font-size:12px;color:var(--muted);margin-bottom:18px;flex-wrap:wrap}
.legend span::before{content:"";display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.l1::before{background:var(--theirs-b)}.l2::before{background:var(--ours-b)}.l3::before{background:var(--check-b)}
.row{display:flex;margin:10px 0}.row.ours{justify-content:flex-end}.row.mid{justify-content:center}
.b{max-width:78%;padding:10px 14px;border-radius:14px;border:1px solid}
.theirs .b{background:var(--theirs);border-color:#d6d9de;border-bottom-left-radius:4px}
.ours .b{background:var(--ours);border-color:#bfdbfe;border-bottom-right-radius:4px}
.mid .b{background:var(--check);border-color:#fcd34d;font-size:13px;max-width:90%;text-align:center}
.mid .b.pass{background:var(--pass);border-color:#86efac}.mid .b.fail{background:var(--fail);border-color:#fca5a5}
.who{font-size:11px;font-weight:600;color:var(--muted);margin-bottom:2px;text-transform:uppercase;letter-spacing:.04em}
.outcome{margin-top:22px;padding:14px 16px;background:var(--card);border-radius:12px;border:1px solid #e5e7eb}
.outcome b{display:inline-block;min-width:150px}
"""


def bubble(m):
    sp, txt, rnd = m["speaker"], html.escape(m["text"]), m["round"]
    if sp == "settlement":
        return f'<div class="row ours"><div class="b"><div class="who">Our Settlement Agent · round {rnd}</div>{txt}</div></div>'
    if sp == "insurer":
        return f'<div class="row theirs"><div class="b"><div class="who">Fubon Cargo claims agent · round {rnd}</div>{txt}</div></div>'
    cls = ""
    if sp == "check":
        cls = " pass" if "PASS" in m["text"] else " fail"
    label = "Settlement Check (back-end service)" if sp == "check" else "Relay / setup"
    return f'<div class="row mid"><div class="b{cls}"><div class="who">{label}</div>{txt}</div></div>'


def render(path: pathlib.Path):
    run = path.stem
    msgs = [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines() if l.strip()]
    summ = ROOT / "runs" / f"{run}.summary.json"
    outcome = ""
    if summ.exists():
        s = json.loads(summ.read_text(encoding="utf-8"))
        outcome = '<div class="outcome">' + "".join(
            f"<div><b>{html.escape(k)}</b>{html.escape(str(v))}</div>" for k, v in s.items()) + "</div>"
    body = "\n".join(bubble(m) for m in msgs)
    page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{run} transcript</title>
<style>{CSS}</style></head><body><div class="wrap">
<h1>{html.escape(TITLES.get(run, run))}</h1>
<p class="sub">ClaimRunner Cell 7 · claim SH1149 · Settlement Agent (Claude Sonnet) vs. insurer agent (Claude Opus), separate contexts, relayed message by message. Synthetic data; nothing is paid or sent.</p>
<div class="legend"><span class="l1">Insurer agent (other firm)</span><span class="l2">Our Settlement Agent</span><span class="l3">Settlement Check / relay</span></div>
{body}
{outcome}
</div></body></html>"""
    (OUT / f"{run}.html").write_text(page, encoding="utf-8")
    return run


if __name__ == "__main__":
    done = [render(p) for p in sorted((ROOT / "runs").glob("*.jsonl"))]
    print("rendered:", ", ".join(done))
