"""Mac 上跟进检查点评审：GLM 全程串行，luna/deepseek/grok 另外排队。"""
from __future__ import annotations

import concurrent.futures as cf
import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/bline_20261113"
SSH = "ssh -S /tmp/codex-eve-20261113.sock"


def grade(tag, lane):
    d = OUT / tag
    with (d / f"grade_{lane}.log").open("a") as log:
        p = subprocess.run([sys.executable, str(ROOT / "scripts/m2_judge.py"), "--cands", str(d / "cands.jsonl"),
                            "--out", str(d / f"judge_{lane}"), "--lanes", "glm" if lane == "glm" else "ld,grok"],
                           stdout=log, stderr=subprocess.STDOUT)
    if p.returncode:
        raise RuntimeError(f"{tag}/{lane} grading failed; see log")
    (d / f"grade_{lane}.complete").write_text("complete\n")
    return tag, lane


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--groups", default="L1,L2,F1")
    ap.add_argument("--no-baseline", action="store_true")
    args = ap.parse_args()
    pools = {"glm": cf.ThreadPoolExecutor(1), "ldg": cf.ThreadPoolExecutor(1)}
    submitted, pending = set(), {}
    mapping = {"人设": "A", "闲聊": "B", "时间场景": "E", "边界": "F", "通用": "G"}
    expected = (set() if args.no_baseline else {"B0_fixed_seed"}) | {f"{g}-{s}" for g in args.groups.split(",") for s in (299, 598, 897)}
    while True:
        subprocess.run(["rsync", "-az", "--include=*/", "--include=replies.jsonl", "--include=inference_state.json", "--exclude=*", "-e", SSH,
                        "root@120.92.122.178:/home/share/user/chenkai/projects/eve/data/bline_20261113/", str(OUT) + "/"], check=True)
        for tag in sorted(expected, key=lambda t: (t != "B0_fixed_seed", t)):
            d = OUT / tag
            if not (d / "replies.jsonl").exists():
                continue
            rows = [json.loads(l) for l in (d / "replies.jsonl").read_text().splitlines()]
            assert len(rows) == 200 and all(r["reply"] for r in rows)
            if not (d / "cands.jsonl").exists():
                for r in rows:
                    r["eval_cat"] = r["cat"]
                    r["cat"] = mapping[r["cat"]]
                    r["drop"] = []
                (d / "cands.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))
            for lane in pools:
                key = tag, lane
                if key not in submitted and not (d / f"grade_{lane}.complete").exists():
                    pending[pools[lane].submit(grade, tag, lane)] = key
                    submitted.add(key)
                    print("GRADE_QUEUED", tag, lane, flush=True)
        for f in list(pending):
            if f.done():
                print("GRADE_DONE", f.result(), flush=True)
                del pending[f]
        if all((OUT / tag / f"grade_{lane}.complete").exists() for tag in expected for lane in pools):
            break
        time.sleep(30)


if __name__ == "__main__":
    main()
