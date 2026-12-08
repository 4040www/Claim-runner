"""Append one relayed message to a run's transcript (runs/<RUN>.jsonl).

The human/orchestrator relay copies each agent's message here verbatim, the
same way a team would paste between two chat windows.

Usage: python3 relay_log.py <RUN> <speaker> <round> <text>
speaker: settlement | insurer | check | relay
"""
import json
import pathlib
import sys

run, speaker, rnd, text = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
path = pathlib.Path(__file__).parent / "runs" / f"{run}.jsonl"
with path.open("a", encoding="utf-8") as f:
    f.write(json.dumps({"round": int(rnd), "speaker": speaker, "text": text},
                       ensure_ascii=False) + "\n")
print(f"logged {run} r{rnd} {speaker}")
