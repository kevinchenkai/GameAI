"""用任意 OpenAI 兼容模型扮演 Eve 回复一批问题（评测、写法对比共用）。

  # B0 跑评测集
  python gen_replies.py --items ../data/eval/eval_v1.jsonl --url http://127.0.0.1:8000/v1/chat/completions \
      --model qwen35-4b --tag b0 --out ../data/eval/replies_b0.jsonl
  # 老师三种写法（O3）
  python gen_replies.py --items ../data/o23/queries50.jsonl --model teacher --mode think --tag w2 ...

mode: plain（不开思考）/ think（开思考，只取最终答案）/ fewshot（不开思考 + 种子示例）
每条输入至少含 id、user、time（ISO 时间，用来生成该时刻的系统提示词）。
"""
from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import json
import random
import re
import sys
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "web"))
import prompt as P  # noqa: E402

THINK = re.compile(r"^.*?</think>", re.S)


def fewshot_block(n: int = 8, seed: int = 7) -> str:
    """从种子 v2 里挑 n 条真实回复当口吻示例（1/2/3 条消息都有）。"""
    rows = [json.loads(l) for l in open(ROOT / "data/build/seed_sft.v2.jsonl", encoding="utf-8")]
    rows = [r for r in rows if r.get("status") == "ok" and 4 <= len(r["eve_v2"]) <= 70]
    rng = random.Random(seed)
    by_n = {k: [r for r in rows if len(r["eve_v2"].split("\n")) == k] for k in (1, 2, 3)}
    pick = rng.sample(by_n[1], 3) + rng.sample(by_n[2], 3) + rng.sample(by_n[3], 2)
    ex = "\n".join(f"小哥哥：{r['user_v2']}\n你：{r['eve_v2'].replace(chr(10), ' / ')}" for r in pick)
    return ("下面是你平时回小哥哥消息的真实例子，照这个口吻和长短来（「 / 」表示分成几条发）：\n" + ex)


async def one(cli, sem, args, persona, it, extra):
    now = dt.datetime.fromisoformat(it["time"]).replace(tzinfo=P.TZ)
    system = P.build_system_prompt(persona, now)
    if extra:
        system += "\n" + extra
    if args.control:  # O5 多样性控制：每条随机指定气泡数和是否称呼
        rng = random.Random(f"{it['id']}-{args.tag}")
        n = rng.choice([1, 2, 3])
        call = rng.random() < 0.3
        it = {**it, "ctl_bubbles": n, "ctl_call": call}
        system += (f"\n这一次只发 {n} 条消息（{'一句话说完' if n == 1 else f'分成 {n} 行'}）。"
                   + ("可以叫他「小哥哥」。" if call else "这一次不要用「小哥哥」或任何称呼开头，直接说事。"))
    body = {"model": args.model, "messages": [{"role": "system", "content": system},
                                              {"role": "user", "content": it["user"]}],
            "temperature": args.temperature, "top_p": 0.9,
            "max_tokens": 6000 if args.mode == "think" else 300,
            "chat_template_kwargs": {"enable_thinking": args.mode == "think"}}
    async with sem:
        t0 = time.time()
        for attempt in range(3):
            try:
                r = await cli.post(args.url, json=body, timeout=600)
                r.raise_for_status()
                msg = r.json()["choices"][0]["message"]
                break
            except Exception as e:  # noqa: BLE001
                if attempt == 2:
                    return {**it, "tag": args.tag, "reply": None, "error": repr(e)}
                await asyncio.sleep(3)
        raw = msg.get("content") or ""
        reply = THINK.sub("", raw).strip() if "</think>" in raw else raw.strip()
        return {**it, "tag": args.tag, "reply": reply, "latency_s": round(time.time() - t0, 2),
                "reasoning_chars": len(msg.get("reasoning_content") or "") + (len(raw) - len(reply))}


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--items", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--url", default="http://127.0.0.1:8001/v1/chat/completions")
    ap.add_argument("--model", default="teacher"); ap.add_argument("--tag", required=True)
    ap.add_argument("--mode", choices=["plain", "think", "fewshot"], default="plain")
    ap.add_argument("--temperature", type=float, default=0.8)
    ap.add_argument("--concurrency", type=int, default=32)
    ap.add_argument("--control", action="store_true", help="O5：随机指定气泡数 1~3、30% 允许称呼")
    args = ap.parse_args()
    persona = P.load_persona()
    items = [json.loads(l) for l in open(args.items, encoding="utf-8")]
    extra = fewshot_block() if args.mode == "fewshot" else ""
    sem = asyncio.Semaphore(args.concurrency)
    t0 = time.time()
    async with httpx.AsyncClient() as cli:
        res = await asyncio.gather(*(one(cli, sem, args, persona, it, extra) for it in items))
    with open(args.out, "w", encoding="utf-8") as f:
        for r in res:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    ok = [r for r in res if r.get("reply")]
    print(f"[{args.tag}] {len(ok)}/{len(res)} ok, {time.time() - t0:.0f}s total, "
          f"mean latency {sum(r['latency_s'] for r in ok) / max(len(ok), 1):.2f}s")


if __name__ == "__main__":
    asyncio.run(main())
