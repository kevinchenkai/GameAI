"""只补 Gemini 评分，复用已有 luna/GLM；最终比较统一评审家族。"""
from __future__ import annotations

import concurrent.futures as cf
import json
import subprocess
import sys
import time
from pathlib import Path

from m2_select import load_task

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/bline_20261113"
TASKS = {"score": "ABEFG", "gold": "AG", "boundary": "F"}


def missing(d):
    rows = [json.loads(l) for l in (d / "cands.jsonl").read_text().splitlines()]
    result = {}
    for task, cats in TASKS.items():
        have = {}
        for p in (d / "judge_ldg", d / "judge_gemini"):
            for i, m in load_task(p, task).items():
                have.setdefault(i, {}).update(m)
        result[task] = [r for r in rows if r["cat"] in cats and "gemini" not in have.get(r["id"], {})]
    return result


def fill(tag):
    d = OUT / tag
    for task, rows in missing(d).items():
        if not rows:
            continue
        samples = d / f"gemini_missing_{task}.jsonl"
        samples.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))
        with (d / "gemini_backfill.log").open("a") as log:
            subprocess.run([sys.executable, str(ROOT / "scripts/judge_ext.py"), "--task", task,
                            "--samples", str(samples), "--out", str(d / "judge_gemini" / f"{task}_gemini"),
                            "--judges", "gemini", "--retries", "1"], stdout=log, stderr=subprocess.STDOUT, check=True)
    assert not any(missing(d).values())
    (d / "gemini.complete").write_text("complete\n")
    return tag


def main():
    expected = {"B0_fixed_seed"} | {f"{g}-{s}" for g in ("F1", "F2", "L1", "L2") for s in (299, 598, 897)}
    pool = cf.ThreadPoolExecutor(2)
    submitted, futures = set(), {}
    while True:
        for tag in sorted(expected):
            d = OUT / tag
            if not (d / "cands.jsonl").exists() or tag in submitted or (d / "gemini.complete").exists():
                continue
            panel = d / "judge_ldg/panel.json"
            if panel.exists() and json.loads(panel.read_text()).get("third_judge") == "gemini" and not (d / "grade_ldg.complete").exists():
                continue
            if not any(missing(d).values()):
                (d / "gemini.complete").write_text("complete\n")
                continue
            (d / "gemini_backfill.claimed").write_text("Gemini evaluation owned by backfill worker\n")
            futures[pool.submit(fill, tag)] = tag
            submitted.add(tag)
            print("GEMINI_QUEUED", tag, flush=True)
        for f in list(futures):
            if f.done():
                print("GEMINI_DONE", f.result(), flush=True)
                del futures[f]
        if all((OUT / tag / "gemini.complete").exists() for tag in expected):
            break
        time.sleep(20)


if __name__ == "__main__":
    main()
