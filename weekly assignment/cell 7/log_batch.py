"""Append many relayed messages at once. stdin: JSON list of [run, speaker, round, text]."""
import json, sys, pathlib
root = pathlib.Path(__file__).parent / "runs"
for run, sp, rnd, text in json.load(sys.stdin):
    with (root / f"{run}.jsonl").open("a", encoding="utf-8") as f:
        f.write(json.dumps({"round": rnd, "speaker": sp, "text": text}, ensure_ascii=False) + "\n")
print("ok")
