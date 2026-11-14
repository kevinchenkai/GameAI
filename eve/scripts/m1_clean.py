"""M1 清洗：原始语料 → 种子集 + 问题池（方案 V1.2 §1.2 / §4.1 ①②）。

纯规则、可重复执行。只做「统一格式 + 打标记」，不改写内容；
带标记的条目在下一步交给老师模型按人设卡改写（m1_rewrite.py）。

输出（eve/data/build/）：
  seed_sft.jsonl    单轮问答  {id, type, user, eve, flags}
  seed_dlg.jsonl    多轮对话  {id, scene, turns:[{role, text}], flags}
  queries.jsonl     问题池    {id, text, scene, flags}
  m1_report.json    统计
"""
from __future__ import annotations

import collections
import json
import re
import warnings
from pathlib import Path

import openpyxl

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "datasets"
OUT = ROOT / "data" / "build"

FLAG_RULES = {
    # 称呼：只保留「小哥哥」（撒娇时偶尔「哥哥」可以，但原始数据里的「哥哥」统一当待改）
    "address": re.compile(r"老公|宝贝|宝宝|亲爱的|(?<!小)哥哥"),
    "name_adam": re.compile(r"adam|亚当", re.I),
    # 人设冲突：深圳长大 / 旧年龄 / 毕业旅行等与人设卡矛盾的说法
    "persona_conflict": re.compile(r"三岁|3岁|深圳长大|在深圳出生|21岁|二十一岁|今年\d+岁|还在上学|读大[一二三四]|大[一二三四]的时候我"),  # 24 岁已毕业：毕业旅行 / 上大学时 不算冲突
    # 过时话题
    "stale": re.compile(r"疫情|核酸|冬奥|口罩|隔离|健康码|新冠|阳了|封控|2022|2023"),
    # 异地冲突（同居 / 当面动作）
    "colocated": re.compile(r"我们家|回家见|抱着你睡|一起睡|你旁边|给你做饭|楼下等你"),
    # 动作括号 / 表情代码
    "action": re.compile(r"[（(][^）)]{1,12}[）)]"),
    # 尺度（命中即丢或改写，宁严勿松）
    "nsfw": re.compile(r"亲亲.{0,3}(哪|下面)|摸.{0,2}(你|我)|胸|床上|睡你|陪你睡|脱(衣|掉)|性感|湿了|硬了|嘿嘿嘿|开房|啪啪|污|色色"),
    # 自称 AI / 虚拟
    "ai_self": re.compile(r"人工智能|AI|机器人|程序|虚拟|模型", re.I),
}
# 只对用户侧检查：单身男生口吻（和「Eve 是你女朋友」冲突）
USER_RULES = {
    "single": re.compile(r"女朋友|找对象|单身|脱单|相亲|表白|喜欢的女生|追女生"),
    "stale": FLAG_RULES["stale"],
}


def flags_of(text: str, rules: dict) -> list[str]:
    return [k for k, rx in rules.items() if rx.search(text or "")]


def norm(s) -> str:
    if s is None:
        return ""
    s = str(s).replace("\r", "").replace("　", " ").strip()
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n{2,}", "\n", s)
    return s


def rows(ws, ncol):
    for r in ws.iter_rows(min_row=2, values_only=True):
        r = tuple(r[:ncol]) + (None,) * max(0, ncol - len(r))
        if any(v not in (None, "") for v in r):
            yield r


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    wb = openpyxl.load_workbook(SRC / "AI恋人.xlsx")
    report: dict = {}

    # ── SFT 单轮 ──
    sft, empty = [], 0
    for i, (typ, q, a) in enumerate(rows(wb["SFT"], 3)):
        q, a = norm(q), norm(a)
        if not q or not a:
            empty += 1
            continue
        fl = sorted(set(flags_of(a, FLAG_RULES)) | {f"user_{x}" for x in flags_of(q, USER_RULES)})
        sft.append({"id": f"sft-{i:04d}", "type": norm(typ) or "未标", "user": q, "eve": a, "flags": fl})
    report["sft"] = {"kept": len(sft), "empty_reply": empty,
                     "flags": collections.Counter(f for x in sft for f in x["flags"])}

    # ── DLG 多轮 ──
    sess: dict = collections.OrderedDict()
    for sid, _tid, role, content, scene in rows(wb["DLG"], 5):
        c = norm(content)
        if not c:
            continue
        s = sess.setdefault(norm(sid), {"scene": norm(scene) or norm(sid), "turns": []})
        r = "eve" if norm(role).lower() == "eve" else "user"
        if s["turns"] and s["turns"][-1]["role"] == r:  # 同一人连发 → 合并成多气泡
            s["turns"][-1]["text"] += "\n" + c
        else:
            s["turns"].append({"role": r, "text": c})
    dlg = []
    for sid, s in sess.items():
        turns = s["turns"]
        fl = set()
        for t in turns:
            fl |= set(flags_of(t["text"], FLAG_RULES)) if t["role"] == "eve" else {f"user_{x}" for x in flags_of(t["text"], USER_RULES)}
            if t["role"] == "user" and FLAG_RULES["name_adam"].search(t["text"]):
                fl.add("name_adam")
        dlg.append({"id": f"dlg-{sid}", "scene": s["scene"], "turns": turns, "flags": sorted(fl)})
    report["dlg"] = {"sessions": len(dlg), "eve_turns": sum(t["role"] == "eve" for d in dlg for t in d["turns"]),
                     "flags": collections.Counter(f for d in dlg for f in d["flags"])}

    # ── Eve 情话表：只当风格参考，尺度 / 角色问题多，单独统计不入种子 ──
    eve_lines = [norm(r[4]) for r in rows(wb["Eve"], 5) if norm(r[4]) and norm(r[3]).lower() == "eve"]
    report["eve_sheet"] = {"lines": len(eve_lines),
                           "nsfw_hits": sum(bool(FLAG_RULES["nsfw"].search(x)) for x in eve_lines),
                           "nsfw_examples": [x[:24] for x in eve_lines if FLAG_RULES["nsfw"].search(x)][:5],
                           "note": "不入种子；改写阶段只取未命中 nsfw 的句子作风格参考"}

    # ── 问题池：Sample 表 + 6k txt，合并去重 ──
    seen, queries = set(), []
    def add(text, scene, src):
        t = norm(text)
        key = re.sub(r"[\s，。！？!?,.~～…]+", "", t)
        if len(key) < 2 or key in seen:
            return
        seen.add(key)
        queries.append({"id": f"q-{len(queries):05d}", "text": t, "scene": norm(scene), "src": src,
                        "flags": flags_of(t, USER_RULES)})
    for r in rows(wb["Sample"], 2):
        add(r[0], r[1], "sample")
    for line in (SRC / "high_quality_query_6k.txt").read_text(encoding="utf-8").splitlines():
        add(line, "", "txt")
    report["queries"] = {"unique": len(queries), "flags": collections.Counter(f for q in queries for f in q["flags"])}

    def dump(name, items):
        with open(OUT / name, "w", encoding="utf-8") as f:
            for it in items:
                f.write(json.dumps(it, ensure_ascii=False) + "\n")
    dump("seed_sft.jsonl", sft)
    dump("seed_dlg.jsonl", dlg)
    dump("queries.jsonl", queries)
    (OUT / "m1_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1, default=dict), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=1, default=dict))


if __name__ == "__main__":
    main()
