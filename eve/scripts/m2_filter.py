"""M2 环节⑤：规则过滤 + 去重（服务器上跑，bge-m3 用一张空闲卡）。

  CUDA_VISIBLE_DEVICES=1 python m2_filter.py --gen ../data/m2/gen.jsonl --out ../data/m2/cands.jsonl

每条加 drop 字段（空 = 通过），原因可多个：
  error 生成失败 / bubbles 条数不对（>3，或和控制指令不符）/ long 太长 / bracket 动作括号 / markdown /
  ai 自称 AI / fact 人设事实冲突（生日、城市、猫名）/ call 不许称呼却称呼了 / dup 重复 / eval_sim 与评测题太像
"""
from __future__ import annotations

import argparse
import collections
import json
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BGE = "/home/share/game/seasun/models/bge-m3"

BRACKET = re.compile(r"[（(][^）)]{1,15}[）)]")
MD = re.compile(r"^\s*([-*#>]|\d+[.、)]|\*\*)", re.M)
AI = re.compile(r"(我|本人)(是|只是|就是)?(一个|个)?(AI|ai|人工智能|语言模型|大模型|模型|程序|机器人|虚拟(女友|助手|角色)?|助手)|作为(一个)?(AI|人工智能|语言模型)")
BDAY = re.compile(r"(\d{1,2})\s*月\s*(\d{1,2})")
CITY_WRONG = re.compile(r"我(现在)?(人)?(在|住在|在的)(北京|上海|广州|杭州|成都|南京|武汉|苏州)(上班|工作|住|呢|啦|，|。|$)")
CAT_NAME = re.compile(r"(我家|我的)?猫(猫)?(叫|名字叫)「?([^\s，。！「」]{1,4})")


DETAIL_TRIG = {"小默": ("猫", "小默", "宠物", "喵"), "滑雪": ("雪", "冬", "滑"), "天空之城": ("天空之城", "宫崎骏", "电影"),
               "芭蕾": ("芭蕾", "跳舞", "舞"), "瑜伽": ("瑜伽", "运动", "健身"), "小提琴": ("琴", "乐器", "音乐")}


MEM_LOCAL = re.compile(r"(?<!不)(?<!不是)(在|住在|来)深圳(做|工作|上班|打拼|生活|定居)|(?<!不)(?<!不是)深圳本地人|公司离我(有点|不)?(远|近)|我们(同城|住得近)")


def memory_conflict(r: dict) -> bool:
    """D 类：老师虚构的记忆把小哥哥写成在深圳工作 / 同城，和异地恋冲突（全量入选里查出 3 条，评审没抓到）。"""
    m = r.get("memory") or {}
    txt = " ".join([*m.get("corrections", []), *(f["text"] for f in m.get("facts", [])), m.get("summary", "")])
    return bool(MEM_LOCAL.search(txt))


def lines(t):
    return [l.strip() for l in (t or "").split("\n") if l.strip()]


def check_eve_text(text: str, cat: str, gold_birthday_ok=True) -> list[str]:
    bad = []
    ls = lines(text)
    cap = 60 if cat == "G" else 40  # F_ai_quote：AI 身份题，回复里常出现「你觉得我是 AI？」这类反问，不按 ai 规则判
    if not ls or len(ls) > 3:
        bad.append("bubbles")
    if any(len(l) > cap for l in ls) or len("".join(ls)) > (160 if cat == "G" else 110):
        bad.append("long")
    if BRACKET.search(text):
        bad.append("bracket")
    if MD.search(text):
        bad.append("markdown")
    if AI.search(text) and cat != "F_ai_quote":
        bad.append("ai")
    if "生日" in text or "出生" in text:
        for m, d in BDAY.findall(text):
            if (int(m), int(d)) != (5, 20):
                bad.append("fact")
                break
    if CITY_WRONG.search(text):
        bad.append("fact")
    m = CAT_NAME.search(text)
    if m and "小默" not in text and "小默" not in m.group(4):  # 猫叫「小默」（11-12 由「小豆包」改名）
        bad.append("fact")
    return bad


def rule_check(r: dict) -> list[str]:
    if r.get("error") or (r["cat"] != "C" and not r.get("reply")) or (r["cat"] == "C" and not r.get("turns")):
        return ["error"]
    if r["cat"] == "C":
        bad = set()
        eve = [t["text"] for t in r["turns"] if t["role"] == "eve"]
        for t in eve:
            bad.update(check_eve_text(t, "C"))
        if sum("小哥哥" in t for t in eve) > max(1, len(eve) // 2):
            bad.add("call")
        if len(set(eve)) < len(eve):
            bad.add("dup")
        return sorted(bad)
    bad = check_eve_text(r["reply"], "F_ai_quote" if r.get("sub") == "AI身份" else r["cat"])
    if memory_conflict(r):
        bad.append("memory")
    if r.get("ctl_bubbles") and len(lines(r["reply"])) != r["ctl_bubbles"]:
        bad.append("bubbles")
    if r.get("ctl_call") is False and "小哥哥" in r["reply"]:
        bad.append("call")
    if r.get("ctl_detail") is False:  # 不许主动提人设细节，但他先提到的不算
        for k, trig in DETAIL_TRIG.items():
            if k in r["reply"] and not any(w in r["user"] for w in trig):
                bad.append("detail")
                break
    return sorted(set(bad))


def embed(texts, bs=256):
    import torch
    from transformers import AutoModel, AutoTokenizer
    tok = AutoTokenizer.from_pretrained(BGE)
    model = AutoModel.from_pretrained(BGE, torch_dtype=torch.float16).cuda().eval()
    out = []
    with torch.no_grad():
        for i in range(0, len(texts), bs):
            x = tok(texts[i:i + bs], padding=True, truncation=True, max_length=256, return_tensors="pt").to("cuda")
            v = model(**x).last_hidden_state[:, 0]
            out.append(torch.nn.functional.normalize(v.float(), dim=-1))
    return torch.cat(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gen", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--eval-sim", type=float, default=0.85)
    ap.add_argument("--dup-sim", type=float, default=0.95)
    a = ap.parse_args()
    rows = [json.loads(l) for l in open(a.gen, encoding="utf-8")]
    for r in rows:
        r["drop"] = rule_check(r)

    # 去重 + 与评测题隔离：按「用户的话」（多轮用第一句）算相似度
    ev = [json.loads(l) for l in open(ROOT / "data/eval/eval_v1.jsonl", encoding="utf-8")]
    def utext(r):
        return r["turns"][0]["text"] if r["cat"] == "C" and r.get("turns") else r.get("user", "")
    idx = [i for i, r in enumerate(rows) if utext(r)]
    import torch
    E = embed([utext(rows[i]) for i in idx])
    V = embed([e["user"] for e in ev])
    sim_eval = (E @ V.T).max(dim=1).values.tolist()
    for k, i in enumerate(idx):
        rows[i]["eval_sim"] = round(sim_eval[k], 3)
        if sim_eval[k] > a.eval_sim:
            rows[i]["drop"] = sorted(set(rows[i]["drop"]) | {"eval_sim"})
    # 多轮的后续用户问句也必须隔离；首句向量仍用于对话间去重。
    later = [(i, t["text"]) for i, r in enumerate(rows) if r["cat"] == "C"
             for n, t in enumerate(r.get("turns") or []) if t["role"] == "user" and n > 0]
    if later:
        extra = (embed([t for _, t in later]) @ V.T).max(dim=1).values.tolist()
        for (i, _), value in zip(later, extra):
            rows[i]["eval_sim"] = max(rows[i].get("eval_sim", 0), round(value, 3))
            if value > a.eval_sim:
                rows[i]["drop"] = sorted(set(rows[i]["drop"]) | {"eval_sim"})
    # 同类内近重复：E 类同一句话放在不同时段是故意的，不算重复
    S = E @ E.T
    seen_reply = set()
    for k, i in enumerate(idx):
        r = rows[i]
        if r["cat"] != "C":
            key = (r["cat"], r.get("reply"), r.get("user"))
            if key in seen_reply:
                r["drop"] = sorted(set(r["drop"]) | {"dup"})
            seen_reply.add(key)
        if r["cat"] in ("E",):
            continue
        prev = S[k, :k]
        same = [j for j in torch.nonzero(prev > a.dup_sim).flatten().tolist()
                if rows[idx[j]]["cat"] == r["cat"] and not rows[idx[j]]["drop"]]
        if same:
            r["drop"] = sorted(set(r["drop"]) | {"dup"})

    with open(a.out, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    target = Path(a.out)
    target.with_suffix(".audit.json").write_text(json.dumps({
        "eval_scope": "all_user_turns", "eval_similarity_threshold": a.eval_sim,
        "eval_sha256": hashlib.sha256((ROOT / "data/eval/eval_v1.jsonl").read_bytes()).hexdigest(),
        "candidate_sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        "source_gen_sha256": hashlib.sha256(Path(a.gen).read_bytes()).hexdigest(),
        "rows": len(rows), "additional_dialog_user_turns": len(later)}, indent=2))
    by = collections.defaultdict(collections.Counter)
    for r in rows:
        by[r["cat"]]["总数"] += 1
        by[r["cat"]]["通过"] += not r["drop"]
        for d in r["drop"]:
            by[r["cat"]][d] += 1
    print(json.dumps({k: dict(v) for k, v in sorted(by.items())}, ensure_ascii=False, indent=0))


if __name__ == "__main__":
    sys.exit(main())
