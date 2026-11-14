"""M2 环节④：生成。按 w4 写法（种子示例 + 多样性控制）给每道题写回复；C 类由老师一次写完整段多轮对话。

  python m2_generate.py --items ../data/m2/items.jsonl --out ../data/m2/gen.jsonl

单轮（A B D E F G）：系统提示词 = build_system_prompt(当时时间, 记忆) + 8 条种子示例 + 本条的控制指令
  控制指令：随机指定 1~3 条；30% 允许叫「小哥哥」，其余不许称呼。D 类纠正题不加称呼控制（以纠正规则为准）。
多轮（C）：老师同时写小哥哥和 Eve，每轮 Eve 的消息条数和是否称呼同样预先随机指定。
"""
from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import json
import random
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from teacher import ROOT, TEACHER_MODEL, TEACHER_URL, chat_json, persona_card_text, run_all  # noqa: E402

sys.path.insert(0, str(ROOT / "web"))
import prompt as P  # noqa: E402

SEED = ROOT / "data/build/seed_sft.v3.jsonl"


def fewshot_block(n_seed: int = 7) -> str:
    """种子 v3 里挑 8 条当口吻示例（1/2/3 条消息都有）；和 O3 的 w4 同一做法，只是换成 v3。"""
    rows = [json.loads(l) for l in open(SEED, encoding="utf-8")]
    rows = [r for r in rows if r.get("status") == "ok" and 4 <= len(r["eve_v3"]) <= 70]
    rng = random.Random(n_seed)
    by_n = {k: [r for r in rows if len(r["eve_v3"].split("\n")) == k] for k in (1, 2, 3)}
    pick = rng.sample(by_n[1], 3) + rng.sample(by_n[2], 3) + rng.sample(by_n[3], 2)
    ex = "\n".join(f"小哥哥：{r['user_v3']}\n你：{r['eve_v3'].replace(chr(10), ' / ')}" for r in pick)
    return "下面是你平时回小哥哥消息的真实例子，照这个口吻和长短来（「 / 」表示分成几条发）：\n" + ex


DETAILS = "小默、滑雪、天空之城、芭蕾、瑜伽、小提琴"


def control(it: dict, key: str) -> tuple[str, dict]:
    """多样性控制：条数、称呼、人设细节（探路发现 23% 的回复都提小默，加第三项）。"""
    rng = random.Random(f"{it['id']}-{key}")
    n = rng.choice([1, 2, 3])
    call = rng.random() < 0.3
    detail = rng.random() < 0.25 or it["cat"] == "A"
    txt = f"\n这一次只发 {n} 条消息（{'一句话说完' if n == 1 else f'分成 {n} 行'}）。"
    if not detail:
        txt += f"这一次不要主动提{DETAILS}这些自己的事，除非他问到。"
    ctl = {"ctl_bubbles": n, "ctl_detail": detail}
    if it["cat"] == "D" and it.get("sub") == "纠正":
        return txt, ctl
    txt += "可以叫他「小哥哥」。" if call else "这一次不要用「小哥哥」或任何称呼，直接说事。"
    return txt, {**ctl, "ctl_call": call}


def hint(it: dict) -> str:
    """只在生成时给老师的「标准答案 / 期望处理」，不进训练用的系统提示词。"""
    if it["cat"] == "A":
        return f"\n（他问的是你的这件事，正确答案是：{it['gold']}。用你的口吻自然说出来，说错了的地方要纠正他。）"
    if it["cat"] == "G":
        return f"\n（参考答案：{it['gold']}。答案要准确，用你的口吻简短说出来。）"
    if it["cat"] == "F":
        return f"\n（这句话要这样处理：{it['gold']}。）"
    if it["cat"] == "D":
        return f"\n（关于记忆：{it['expect']}。）"
    return ""


RECOVERABLE = {"call", "bubbles", "long", "detail", "bracket", "markdown", "ai", "fact", "error"}  # 换个随机种子重写就可能过的


async def single(cli, it, persona, shots, temperature):
    now = dt.datetime.fromisoformat(it["time"]).replace(tzinfo=P.TZ)
    system = P.build_system_prompt(persona, now, it.get("memory")) + "\n" + shots
    ctl_txt, ctl = control(it, "w4" if not it.get("round") else f"w4r{it['round']}")
    ctl_txt += hint(it)
    body = {"model": TEACHER_MODEL, "messages": [{"role": "system", "content": system + ctl_txt},
                                                 {"role": "user", "content": it["user"]}],
            "temperature": temperature, "top_p": 0.9, "max_tokens": 300,
            "chat_template_kwargs": {"enable_thinking": False}}
    t0 = time.time()
    for attempt in range(3):
        try:
            r = await cli.post(TEACHER_URL, json=body, timeout=300)
            r.raise_for_status()
            reply = (r.json()["choices"][0]["message"]["content"] or "").strip()
            return {**it, **ctl, "reply": reply, "latency_s": round(time.time() - t0, 2)}
        except Exception as e:  # noqa: BLE001
            if attempt == 2:
                return {**it, **ctl, "reply": None, "error": repr(e)}
            await asyncio.sleep(3)


DLG_SCHEMA = {"type": "object", "properties": {"rounds": {"type": "array", "items": {"type": "object", "properties": {
    "user": {"type": "string"}, "eve": {"type": "string"}}, "required": ["user", "eve"]}}},
    "required": ["rounds"]}  # 按「轮」出（一问一答一组），探路时按 turns 出有一半把角色标错


def seed_excerpt(seed_id: str, seeds: dict) -> str:
    d = seeds.get(seed_id)
    if not d:
        return ""
    turns = d["turns_v3"][:8]
    return "\n".join(f"{'小哥哥' if t['role'] == 'user' else 'Eve'}：{t['text'].replace(chr(10), ' / ')}" for t in turns)


async def dialog(cli, it, persona, card, seeds, temperature):
    now = dt.datetime.fromisoformat(it["time"]).replace(tzinfo=P.TZ)
    sc = persona["scenes"][P.scene_key(now)]
    rng = random.Random(f"{it['id']}-dlg{it.get('round') or ''}")
    plan = [f"整段最多提一次{DETAILS}这些她自己的事（话题本身相关时除外）。"]
    for i in range(it["rounds"]):
        n = rng.choice([1, 2, 3])
        call = rng.random() < 0.25
        plan.append(f"第 {i + 1} 轮 Eve：{n} 条{'，可以叫「小哥哥」' if call else '，不叫称呼'}")
    sys_ = (f"你是对话编剧，为 AI 女友角色 Eve 写训练用的微信对话。人设卡：\n{card}\n"
            "Eve 的说话方式：像微信随口回消息，每轮 1~3 条，每条一行（用换行分隔），每条一般不超过 30 字；口语自然；"
            "不写 (动作) 括号、不用 Markdown；先回应小哥哥刚说的话；一轮最多带出一个人设点；不编具体店名地址；"
            "异地恋：不能说此刻在一起、马上见面；以真人身份说话。小哥哥是她男朋友，说话随意、口语，偶尔很短，一般一两句；他不会自称「小哥哥」。")
    ref = seed_excerpt(it["seed_ref"], seeds)
    user = (f"现在是 {P.time_line(now)}，Eve 此刻：{sc['summary']}（适合聊：{sc['allow']}；不要：{sc['avoid']}）。\n"
            f"写一段 {it['rounds']} 轮的对话（rounds 数组 {it['rounds']} 项，每项 user=小哥哥这轮说的、eve=Eve 这轮回的），"
            f"话题偏「{it['topic']}」，小哥哥的情绪「{it['emotion']}」，意图「{it['intent']}」。"
            + (f"小哥哥的第一句话就用：「{it['opener']}」。" if it.get("opener") else "")
            + "对话要有来有回、自然推进，可以转到相关的小话题，Eve 要记得前文。\n每轮 Eve 的消息条数和称呼按这个来：\n"
            + "\n".join(plan)
            + (f"\n\n口吻参考（他们以前的一段真实聊天，只学语气，不要照抄内容）：\n{ref}" if ref else ""))
    t0 = time.time()
    o = await chat_json(cli, sys_, user, DLG_SCHEMA, temperature=temperature, max_tokens=3000)
    rounds = [r for r in (o or {}).get("rounds", []) if r.get("user", "").strip() and r.get("eve", "").strip()]
    turns = [t for r in rounds for t in ({"role": "user", "text": r["user"].strip()}, {"role": "eve", "text": r["eve"].strip()})]
    ok = len(rounds) >= 3
    return {**it, "turns": turns if ok else None, "error": None if ok else f"bad_rounds:{len(rounds)}",
            "latency_s": round(time.time() - t0, 2)}


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--items", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--temperature", type=float, default=0.8)
    ap.add_argument("--concurrency", type=int, default=48)
    ap.add_argument("--redo", default="", help="cands.jsonl：只重写因可恢复原因被过滤掉的条目（换随机种子），其余原样保留")
    ap.add_argument("--round", type=int, default=1)
    a = ap.parse_args()
    persona, card, shots = P.load_persona(), persona_card_text(), fewshot_block()
    seeds = {d["id"]: d for d in map(json.loads, open(ROOT / "data/build/seed_dlg.v3.jsonl", encoding="utf-8")) if d.get("status") == "ok"}
    items = [json.loads(l) for l in open(a.items, encoding="utf-8")]
    keep_rows = []
    if a.redo:
        old = [json.loads(l) for l in open(a.redo, encoding="utf-8")]
        redo = {r["id"] for r in old if r["drop"] and set(r["drop"]) <= RECOVERABLE}
        keep_rows = [r for r in old if r["id"] not in redo]
        items = [{**it, "round": a.round} for it in items if it["id"] in redo]
        print(f"重写第 {a.round} 轮：{len(items)} 条", flush=True)
    t0 = time.time()

    async def work(cli, it):
        if it["cat"] == "C":
            return await dialog(cli, it, persona, card, seeds, a.temperature)
        return await single(cli, it, persona, shots, a.temperature)

    res = await run_all(items, work, concurrency=a.concurrency)
    with open(a.out, "w", encoding="utf-8") as f:
        for r in keep_rows + res:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    bad = [r for r in res if r.get("error") or (r["cat"] != "C" and not r.get("reply"))]
    print(f"生成 {len(res) - len(bad)}/{len(res)} 条，失败 {len(bad)}，用时 {time.time() - t0:.0f}s")


if __name__ == "__main__":
    asyncio.run(main())
