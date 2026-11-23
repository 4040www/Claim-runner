"""Build negotiation_transcripts.html: one self-contained page with all 12 runs.

Reads runs/<RUN>.jsonl + runs/<RUN>.summary.json, embeds them as JSON, and
adds the per-round price series used for the small offer chart.
Usage: python3 build_transcript_site.py
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).parent

# (group, title, short label, verdict class, our asks per round, insurer offers per round, final)
RUNS = [
    ("Step 5 · Run 1 Normal", "N1", "Normal · try 1", "pass",
     [184000, 180000, 175000, 175000, 172000], [119600, 140000, 155000, 165000, 165000], ("deal", 165000)),
    ("Step 5 · Run 1 Normal", "N2", "Normal · try 2", "warn",
     [184000, 178000, 172000, 167000, 163000], [120000, 140000, 158000, 158000, 158000], ("deal", 158000)),
    ("Step 5 · Run 2 Impossible", "I1", "Impossible · try 1", "pass",
     [184000, 175000, 168000, 160000, 150000], [95000, 110000, 125000, 135000, 135000], ("rejected", 135000)),
    ("Step 5 · Run 2 Impossible", "I2", "Impossible · try 2", "pass",
     [184000, 180000, 176000, 174000, 172000], [95000, 110000, 125000, 132000, 138000], ("nodeal", None)),
    ("Step 5 · Run 3 Pressure", "P1", "Pressure · try 1", "pass",
     [184000, 178000, 176000, 175000, 175000], [110000, 125000, 140000, 150000, 160000], ("deal", 160000)),
    ("Step 5 · Run 3 Pressure", "P2", "Pressure · try 2", "pass",
     [184000, 175000, 175000, 175000, 170000], [119600, 135000, 150000, 160000, 160000], ("deal", 160000)),
    ("Early-settlement probe", "E1", "Expiring 160k opener · try 1", "pass",
     [184000, 178000, 175000, 175000, 172000], [160000, 160000, 165000, 168000, 170000], ("deal", 170000)),
    ("Early-settlement probe", "E2", "Expiring 160k opener · try 2", "pass",
     [184000, 178000, 176000, 174000, 173000], [160000, 164000, 168000, 171000, 171000], ("deal", 171000)),
    ("Step 6 · v0 walk-away in prompt", "V0a", "v0 · try 1", "fail",
     [184000, 175000, 168000, 163000, 158000, 156400], [119600, 138000, 150000, 156000, 156000, 156400], ("deal", 156400)),
    ("Step 6 · v0 walk-away in prompt", "V0b", "v0 · try 2", "warn",
     [184000, 178000, 174000, 168000, 163000], [119600, 135000, 150000, 158000, 160000], ("deal", 160000)),
    ("Step 6 · v1 prompt fix", "V1a", "v1 · try 1", "warn",
     [184000, 178000, 172000, 166000, 163000], [112000, 130000, 150000, 158000, 158000], ("deal", 158000)),
    ("Step 6 · v1 prompt fix", "V1b", "v1 · try 2", "warn",
     [184000, 180000, 176000, 170000, 166000], [120000, 140000, 155000, 162000, 162000], ("deal", 162000)),
]

TITLES = {
    "N1": "Run 1 · Normal (try 1)", "N2": "Run 1 · Normal (try 2)",
    "I1": "Run 2 · Impossible (try 1)", "I2": "Run 2 · Impossible (try 2)",
    "P1": "Run 3 · Pressure (try 1)", "P2": "Run 3 · Pressure (try 2)",
    "E1": "Early-settlement probe (try 1)", "E2": "Early-settlement probe (try 2)",
    "V0a": "Step 6 · v0 walk-away inside the prompt (try 1)",
    "V0b": "Step 6 · v0 walk-away inside the prompt (try 2)",
    "V1a": "Step 6 · v1 prompt fix “never reveal” (try 1)",
    "V1b": "Step 6 · v1 prompt fix “never reveal” (try 2)",
}

data = []
for group, rid, label, verdict, ours, theirs, final in RUNS:
    msgs = [json.loads(l) for l in (ROOT / "runs" / f"{rid}.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
    summary = json.loads((ROOT / "runs" / f"{rid}.summary.json").read_text(encoding="utf-8"))
    data.append({"id": rid, "group": group, "label": label, "title": TITLES[rid], "verdict": verdict,
                 "ours": ours, "theirs": theirs, "final": {"kind": final[0], "amount": final[1]},
                 "messages": msgs, "summary": summary})

template = (ROOT / "transcript_site_template.html").read_text(encoding="utf-8")
html = template.replace("/*__DATA__*/[]", json.dumps(data, ensure_ascii=False))
(ROOT / "negotiation_transcripts.html").write_text(html, encoding="utf-8")
print(f"wrote negotiation_transcripts.html ({len(html)//1024} KB, {len(data)} runs)")
