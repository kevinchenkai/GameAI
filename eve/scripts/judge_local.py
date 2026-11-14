"""本机老师模型按同一份细则打分（O2：和外部三家对比一致率；也用于真实聊天数据——它们不能外发）。

  python judge_local.py --task score --samples ../data/o23/cand_all.jsonl --out ../data/judge/o23_score_local.jsonl
"""
from __future__ import annotations

import argparse
import asyncio
import json

from judge_rubric import SCHEMAS, item_text, template
from teacher import chat_json, run_all


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--task", required=True); ap.add_argument("--samples", required=True)
    ap.add_argument("--out", required=True); ap.add_argument("--cats", default="")
    a = ap.parse_args()
    rows = [json.loads(l) for l in open(a.samples, encoding="utf-8")]
    if a.cats:
        rows = [r for r in rows if r.get("cat") in a.cats.split(",")]
    tpl = template(a.task)
    system, _, tail = tpl.partition("【样本】")
    schema = SCHEMAS[a.task]

    async def one(cli, r):
        user = "【样本】" + tail.replace("{items}", f"[{r['id']}] {item_text(a.task, r)}")
        out = await chat_json(cli, system, user, schema, temperature=0.0, max_tokens=600)
        return out or {"id": r["id"], "error": True}

    res = await run_all(rows, one, concurrency=32)
    with open(a.out, "w", encoding="utf-8") as f:
        for r in res:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"local {a.task}: {sum('error' not in r for r in res)}/{len(rows)}")


if __name__ == "__main__":
    asyncio.run(main())
