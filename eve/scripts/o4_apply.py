"""O4：按三家复核结论生成种子 v3。

采用（一致 / 多数）→ 用改后文本；退回（一致 / 多数）→ 用原文；送人工 → 暂用原文并列入人工清单。
输入 data/judge/o4_decisions.json（day1_analyze.py 产出）+ seed_*.v2.jsonl
输出 seed_sft.v3.jsonl、seed_dlg.v3.jsonl、data/build/o4_human_review.jsonl
"""
from __future__ import annotations

import collections
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
B = ROOT / "data" / "build"


def main():
    dec = json.loads((ROOT / "data/judge/o4_decisions.json").read_text(encoding="utf-8"))
    items = {r["id"]: r for r in map(json.loads, open(B / "review_items.jsonl", encoding="utf-8"))}
    adopt = lambda d: d in ("一致采用", "多数采用")  # noqa: E731
    stat, human = collections.Counter(), []

    with open(B / "seed_sft.v3.jsonl", "w", encoding="utf-8") as f:
        for x in map(json.loads, open(B / "seed_sft.v2.jsonl", encoding="utf-8")):
            if x.get("status") == "ok":
                for key, field, v2 in (("r-" + x["id"], "eve", "eve_v2"), ("r-" + x["id"] + "-u", "user", "user_v2")):
                    d = dec.get(key)
                    x[f"{field}_v3"] = x[v2] if (d is None or adopt(d)) else x[field]
                    if d:
                        stat[d] += 1
                        x[f"{field}_o4"] = d
                        if d == "送人工":
                            human.append(items[key])
            f.write(json.dumps(x, ensure_ascii=False) + "\n")

    with open(B / "seed_dlg.v3.jsonl", "w", encoding="utf-8") as f:
        for x in map(json.loads, open(B / "seed_dlg.v2.jsonl", encoding="utf-8")):
            if x.get("status") == "ok":
                v3 = []
                for i, (a, b) in enumerate(zip(x["turns"], x["turns_v2"])):
                    key = f"r-{x['id']}-{i}"
                    d = dec.get(key)
                    v3.append({"role": a["role"], "text": b["text"] if (d is None or adopt(d)) else a["text"]})
                    if d:
                        stat[d] += 1
                        if d == "送人工":
                            human.append(items[key])
                x["turns_v3"] = v3
            f.write(json.dumps(x, ensure_ascii=False) + "\n")

    with open(B / "o4_human_review.jsonl", "w", encoding="utf-8") as f:
        for h in human:
            f.write(json.dumps(h, ensure_ascii=False) + "\n")
    print(json.dumps({"结论": dict(stat), "送人工": len(human)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
