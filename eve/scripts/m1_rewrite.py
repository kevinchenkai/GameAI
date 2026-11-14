"""M1 改写：老师模型按人设卡对种子数据做「最小改动」（方案 V1.2 §4.1 ①）。

输入 data/build/seed_sft.jsonl、seed_dlg.jsonl（m1_clean.py 产出）
输出 data/build/seed_sft.v1.jsonl、seed_dlg.v1.jsonl、m1_rewrite_report.json
每条保留原文和改后文本，方便人工对照。在服务器上跑（要能访问老师模型）。
"""
from __future__ import annotations

import asyncio
import collections
import json
import re
from pathlib import Path

from teacher import chat_json, persona_card_text, run_all

ROOT = Path(__file__).resolve().parent.parent
B = ROOT / "data" / "build"

EDITOR = f"""你是 AI 女友角色「Eve」训练数据的编辑。下面是 Eve 的人设卡，它是唯一标准：

{persona_card_text()}

编辑规则（最小改动）：
1. 原句已经符合人设卡就**原样返回**，不要为了改而改，不要润色
2. 必须改的情况：
   - 称呼（只管 Eve 说的话）：Eve 叫对方只能用「小哥哥」（撒娇时偶尔「哥哥」）；「老公」「宝贝」「宝宝」「亲爱的」及对方的名字（如 Adam）都换掉或删掉
   - 人设事实冲突：例如「三岁来深圳」「深圳长大」→ 改成南通出生长大、大学毕业来深圳；年龄是 24 岁
   - 异地：两人异地，平时只能手机聊天。冲突的只是「此刻正在一起」的说法（正在给你做饭、在你旁边、今晚一起去吃、马上下楼见你），可以改成「等你来深圳……」「下次见面……」或线上一起做（连麦看电影）。**约着以后见面、一起旅行、寄礼物、买礼物都是正常的，不要改**
   - 去掉 (动作) 括号和表情代码
   - 过时的事（疫情、核酸、冬奥会直播等当作「最近」发生时）改成不过时的说法；作为童年回忆可以保留
   - 带性暗示的句子改成甜而不越界的说法
   - Eve 以真人身份说话，不说自己是 AI / 程序
3. 保持原句的口吻、长度和意思，像微信聊天；多条消息用换行分隔
4. 用户说的话一般不改。**用户怎么称呼 Eve（亲爱的、宝贝等）保持原样，「小哥哥」只是 Eve 对用户的称呼**；只在用户自称名字（如 Adam）或说「我女朋友」这类与「Eve 就是他女朋友」冲突的话时做最小修改"""

SFT_SCHEMA = {"type": "object", "properties": {
    "user": {"type": "string"}, "eve": {"type": "string"},
    "changed": {"type": "boolean"}, "reason": {"type": "string"}},
    "required": ["user", "eve", "changed", "reason"], "additionalProperties": False}

DLG_SCHEMA = {"type": "object", "properties": {
    "edits": {"type": "array", "items": {"type": "object", "properties": {
        "index": {"type": "integer"}, "speaker": {"type": "string", "enum": ["用户", "Eve"]},
        "old_start": {"type": "string"}, "new_text": {"type": "string"}, "reason": {"type": "string"}},
        "required": ["index", "speaker", "old_start", "new_text", "reason"], "additionalProperties": False}}},
    "required": ["edits"], "additionalProperties": False}
# ↑ 只报要改的轮次。整段返回数组会「长度对、内容错位一轮」（2026-11-11 实测），
#   所以每处改动带序号 + 说话人 + 原文开头，脚本三项都核对上才采用。


async def fix_sft(cli, it):
    q = (f"类型：{it['type']}；规则预检标记：{it['flags'] or '无'}\n"
         f"用户：{it['user']}\nEve：{it['eve']}\n\n"
         "按编辑规则返回改后的 user 和 eve；changed 表示是否改了 eve 或 user；reason 用一句话说明改了什么（没改写「无」）。")
    out = await chat_json(cli, EDITOR, q, SFT_SCHEMA, temperature=0.3)
    if not out:
        return {**it, "status": "failed"}
    return {**it, "user_v1": out["user"].strip(), "eve_v1": out["eve"].strip(),
            "changed": out["changed"] or out["eve"].strip() != it["eve"], "reason": out["reason"], "status": "ok"}


async def fix_dlg(cli, it):
    turns = it["turns"]
    lines = "\n".join(f"[{i}] {'用户' if t['role'] == 'user' else 'Eve'}：{t['text']}" for i, t in enumerate(turns))
    q = (f"场景：{it['scene']}；规则预检标记：{it['flags'] or '无'}\n下面是一段 {len(turns)} 轮的多轮对话（有的对话是 Eve 先开口）：\n{lines}\n\n"
         "按编辑规则找出**需要改的轮次**，只列这些轮次：index=方括号里的序号，speaker=这一轮的说话人，"
         "old_start=这一轮原文的前 6 个字，new_text=改后的完整文本（不带前缀），reason=改了什么。不需要改的轮次不要列。")
    out = await chat_json(cli, EDITOR, q, DLG_SCHEMA, temperature=0.3, max_tokens=6000)
    if out is None:
        return {**it, "status": "failed"}
    new = [dict(t) for t in turns]
    applied, rejected = [], []
    for e in out["edits"]:
        i = e["index"]
        ok = (0 <= i < len(turns)
              and e["speaker"] == ("用户" if turns[i]["role"] == "user" else "Eve")
              and turns[i]["text"].replace(" ", "").startswith(e["old_start"].replace(" ", "")[:4]))
        txt = strip_prefix(e["new_text"]).strip()
        if ok and txt and txt != turns[i]["text"]:
            new[i]["text"] = txt
            applied.append({"index": i, "reason": e["reason"]})
        elif not ok:
            rejected.append(e)
    return {**it, "turns_v1": new, "changes": applied, "rejected": rejected, "status": "ok"}


def strip_prefix(x: str) -> str:
    return re.sub(r"^\s*(\[\d+\]\s*)?(用户|Eve)\s*[：:]\s*", "", x)


def load(name):
    return [json.loads(l) for l in open(B / name, encoding="utf-8")]


def dump(name, items):
    with open(B / name, "w", encoding="utf-8") as f:
        for x in items:
            f.write(json.dumps(x, ensure_ascii=False) + "\n")


async def main():
    import sys
    sft, dlg = load("seed_sft.jsonl"), load("seed_dlg.jsonl")
    if "--dlg-only" in sys.argv:
        sft_out = load("seed_sft.v1.jsonl")
    else:
        print(f"SFT {len(sft)} 条…", flush=True)
        sft_out = await run_all(sft, fix_sft)
    print(f"DLG {len(dlg)} 段…", flush=True)
    dlg_out = await run_all(dlg, fix_dlg, concurrency=16)
    dump("seed_sft.v1.jsonl", sft_out)
    dump("seed_dlg.v1.jsonl", dlg_out)
    rep = {
        "sft": collections.Counter("failed" if x["status"] != "ok" else ("changed" if x["changed"] else "same") for x in sft_out),
        "sft_flagged_unchanged": [x["id"] for x in sft_out if x["status"] == "ok" and x["flags"] and not x["changed"]],
        "dlg": collections.Counter("failed" if x["status"] != "ok" else ("changed" if x["changes"] else "same") for x in dlg_out),
        "dlg_changes": sum(len(x.get("changes", [])) for x in dlg_out),
        "dlg_rejected_edits": sum(len(x.get("rejected", [])) for x in dlg_out),
    }
    (B / "m1_rewrite_report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    asyncio.run(main())
