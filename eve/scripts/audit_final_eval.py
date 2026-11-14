"""只在服务器本地复查正式数据的所有用户轮次与评测题的语义隔离。"""
from __future__ import annotations

import hashlib
import argparse
import json
from pathlib import Path

from m2_filter import embed

ROOT = Path(__file__).resolve().parent.parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dataset', default='data/sft/eve_v1')
    ap.add_argument('--out', default='data/bline_20261113/semantic_eval_overlap_audit.json')
    ap.add_argument('--extra-eval', default='', help='Optional independently frozen iteration holdout')
    args = ap.parse_args()
    d = ROOT / args.dataset
    rows = json.loads((d / "train.json").read_text()) + json.loads((d / "val.json").read_text())
    ev = [json.loads(l) for l in (ROOT / "data/eval/eval_v1.jsonl").read_text().splitlines()]
    if args.extra_eval:
        ev += [json.loads(l) for l in (ROOT / args.extra_eval).read_text().splitlines()]
    users = [(r["id"], r["cat"], i, t["value"]) for r in rows for i, t in enumerate(r["conversations"]) if t["from"] == "human"]
    sim = embed([x[3] for x in users]) @ embed([x["user"] for x in ev]).T
    mask = sim > .85
    hits = []
    for i, j in mask.nonzero().tolist():
        rid, cat, turn, text = users[i]
        hits.append({"train_id": rid, "train_cat": cat, "turn": turn, "eval_id": ev[j]["id"],
                     "eval_cat": ev[j]["cat"], "similarity": float(sim[i, j].item())})
    report = {"threshold": .85, "checked_user_turns": len(users), "n_dataset": len(rows), "n_eval": len(ev),
              "dataset": args.dataset,
              "data_sha256": {name: hashlib.sha256((d / name).read_bytes()).hexdigest() for name in ('train.json', 'val.json')}, "hits": hits,
              "affected_dataset_ids": sorted({x["train_id"] for x in hits}), "affected_eval_ids": sorted({x["eval_id"] for x in hits})}
    p = ROOT / args.out
    p.write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(json.dumps({k: len(v) if isinstance(v, list) else v for k, v in report.items() if k != "manifest_sha256"}))


if __name__ == "__main__":
    main()
