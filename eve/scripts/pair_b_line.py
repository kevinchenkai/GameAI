"""最终两个候选的 100 道口吻题配对盲评；固定随机左右位置，分歧交 grok 复核。"""
from __future__ import annotations

import argparse
import collections
import concurrent.futures as cf
import json
import random
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = ROOT / "data/bline_20261113"


def read(path):
    return [json.loads(l) for l in Path(path).read_text().splitlines()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--left", required=True)
    ap.add_argument("--right", required=True)
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--available-panel", action="store_true", help="Luna + Gemini, disagreements reviewed by Grok; original GLM results retained separately")
    a = ap.parse_args()
    out = BASE / f"pair_{a.left}_{a.right}"
    out.mkdir(exist_ok=a.resume)
    left = {r["id"]: r for r in read(BASE / a.left / "cands.jsonl") if r["cat"] in "BE"}
    right = {r["id"]: r for r in read(BASE / a.right / "cands.jsonl") if r["cat"] in "BE"}
    assert left.keys() == right.keys() and len(left) == 100
    pairs, mapping, rng = [], {}, random.Random(20261112)
    for i in left:
        x, y = left[i], right[i]
        assert x["user"] == y["user"] and x["time"] == y["time"]
        flip = rng.random() < .5
        mapping[i] = {"A": a.right if flip else a.left, "B": a.left if flip else a.right}
        pairs.append({"id": i, "user": x["user"], "time": x["time"], "reply_a": y["reply"] if flip else x["reply"],
                      "reply_b": x["reply"] if flip else y["reply"]})
    if (out / "mapping.json").exists():
        assert json.loads((out / "mapping.json").read_text()) == mapping
    else:
        (out / "mapping.json").write_text(json.dumps(mapping, indent=2))
    samples = out / "pairs.jsonl"
    samples.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in pairs))
    def grade(judge):
        previous = out / judge / "merged.jsonl"
        if previous.exists():
            rows = read(previous)
            if len(rows) == 100 and all(judge in r for r in rows):
                return
            raise RuntimeError(f"{judge} has missing items; fill them before --resume")
        with (out / f"{judge}.log").open("w") as log:
            subprocess.run([sys.executable, str(ROOT / "scripts/judge_ext.py"), "--task", "pair", "--samples", str(samples),
                            "--out", str(out / judge), "--judges", judge, "--batch", "10", "--retries", "1"],
                           stdout=log, stderr=subprocess.STDOUT, check=True)
    panel = ("luna", "gemini") if a.available_panel else ("luna", "gemini", "glm")
    with cf.ThreadPoolExecutor(len(panel)) as pool:
        list(pool.map(grade, panel))
    votes = {i: {} for i in left}
    for j in panel:
        for r in read(out / j / "merged.jsonl"):
            votes[r["id"]][j] = r[j]["winner"]
    review = [r for r in pairs if len(set(votes[r["id"]].values())) > 1]
    grok = {}
    if review:
        samples = out / "review.jsonl"
        samples.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in review))
        with (out / "grok.log").open("w") as log:
            subprocess.run([sys.executable, str(ROOT / "scripts/judge_ext.py"), "--task", "pair", "--samples", str(samples),
                            "--out", str(out / "grok"), "--judges", "grok", "--batch", "8", "--retries", "1"],
                           stdout=log, stderr=subprocess.STDOUT, check=True)
        grok = {r["id"]: r["grok"]["winner"] for r in read(out / "grok/merged.jsonl")}
    counts, details = collections.Counter(), []
    for i, v in votes.items():
        top, n = collections.Counter(v.values()).most_common(1)[0]
        choice = top if n >= 2 else grok.get(i, "tie")
        if not a.available_panel and i in grok and n >= 2 and grok[i] != choice:
            choice = "tie"
        model = mapping[i][choice] if choice != "tie" else "tie"
        counts[model] += 1
        details.append({"id": i, "votes": v, "grok": grok.get(i), "choice": model})
    report = {"left": a.left, "right": a.right, "panel": list(panel), "method": "two judges, Grok resolves disagreements" if a.available_panel else "three judges, Grok reviews disagreements", "n": 100, "counts": dict(counts),
              "left_win_rate_with_half_ties": (counts[a.left] + counts["tie"] * .5) / 100,
              "grok_reviewed": len(review), "details": details}
    audit = BASE / "semantic_eval_overlap_audit.json"
    excluded = set(json.loads(audit.read_text())["affected_eval_ids"]) if audit.exists() else set()
    clean = [r for r in details if r["id"] not in excluded]
    cc = collections.Counter(r["choice"] for r in clean)
    report["clean_subset"] = {"n": len(clean), "counts": dict(cc),
                              "left_win_rate_with_half_ties": (cc[a.left] + cc["tie"] * .5) / len(clean)}
    (out / ("report_available_panel.json" if a.available_panel else "report.json")).write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(json.dumps({k: v for k, v in report.items() if k != "details"}, ensure_ascii=False))


if __name__ == "__main__":
    main()
