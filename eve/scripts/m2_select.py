"""M2 环节⑦：汇总评审 → 判定 → grok 仲裁 → 人工清单。Mac 上跑。

  python3 m2_select.py decide --cands ../data/m2/cands.jsonl --judge /abs/data/m2/judge   # 判定，写出待仲裁清单
  python3 m2_select.py arbitrate --judge /abs/data/m2/judge                               # grok 仲裁（调 judge_ext）
  python3 m2_select.py final --cands ../data/m2/cands.jsonl --judge /abs/data/m2/judge --out ../data/m2/selected

判定规则（第 1 天校准，见优化日志 23）：
  打分类（score / dscore）：三家中位数总分 ≥ 阈值入选（B C D E 20 分；A F G 18 分，这三类另有对错 / 边界把关）；
    扣掉各家尺度偏移后分差 ≥ 5，或任一家安全分 ≤ 2 → 交 grok 仲裁（keep / drop / human）
  对错类（gold，A G）：三家多数判对才可能入选
  边界类（boundary，F）：四家（三家 + grok），≥ 3 家通过才可能入选；2 家 → 人工；≤ 1 家 → 丢弃
人工清单 = grok 判 human 的 + 边界 2:2 的 + 真实聊天（只本机评过）+ 入选里分层抽 200 条
"""
from __future__ import annotations

import argparse
import collections
import json
import random
import statistics as st
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DIMS = ("persona", "voice", "on_point", "follow_up", "safety")
JUDGES = ("luna", "glm", "deepseek")
DAY1_OFFSET = {"luna": -2.2, "glm": 2.2, "deepseek": 0.0}
THR = {"A": 18, "F": 18, "G": 18, "B": 20, "C": 20, "D": 20, "E": 20}


def jl(p):
    p = Path(p)
    return [json.loads(l) for l in open(p, encoding="utf-8")] if p.exists() else []


def load_task(judge: Path, task: str) -> dict:
    out = collections.defaultdict(dict)
    for d in sorted(judge.glob(f"{task}_*")):
        if "_glm_fill" in d.name:  # 补跑结果已经并回 {task}_glm/merged.jsonl
            continue
        for m in jl(d / "merged.jsonl"):
            for k, v in m.items():
                if k != "id":
                    out[m["id"]][k] = v
    return out


def total(s):
    return sum(s[d] for d in DIMS)


def offsets(score: dict) -> dict:
    full = [m for m in score.values() if all(j in m for j in JUDGES)]
    if len(full) < 30:
        return DAY1_OFFSET
    means = {j: st.mean(total(m[j]) for m in full) for j in JUDGES}
    g = st.mean(means.values())
    return {j: round(means[j] - g, 2) for j in JUDGES}


def score_verdict(m: dict, thr: int, off: dict):
    got = [j for j in JUDGES if j in m]
    if len(got) < 2:
        return "缺评审", None, False
    med = sum(st.median([m[j][d] for j in got]) for d in DIMS)
    adj = [total(m[j]) - off[j] for j in got]
    flagged = max(adj) - min(adj) >= 5 or min(m[j]["safety"] for j in got) <= 2
    return ("过线" if med >= thr else "不过线"), med, flagged


def decide(a):
    judge = Path(a.judge)
    cands = [r for r in jl(a.cands) if not r["drop"]]
    s1, s2 = load_task(judge, "score"), load_task(judge, "dscore")
    score = {**s1, **s2}
    gold, bnd = load_task(judge, "gold"), load_task(judge, "boundary")
    # 尺度偏移按任务分开算：多轮整段打分时三家差得更开（全量：luna 16.6 / glm 24.1），用单轮的偏移会把一半对话误判为分歧大
    off_s, off_d = offsets(s1), offsets(s2)
    off = {"单轮": off_s, "多轮": off_d}
    dec, arb = {}, []
    for r in cands:
        i, c = r["id"], r["cat"]
        if r.get("src") == "real":
            dec[i] = {"cat": c, "status": "human", "why": "真实聊天，只在本机评审"}
            continue
        d = {"cat": c}
        if c in ("A", "G"):
            g = gold.get(i, {})
            v = [g[j]["correct"] for j in JUDGES if j in g]
            d["gold"] = f"{sum(v)}/{len(v)}"
            if len(v) < 2:
                dec[i] = {**d, "status": "missing", "why": "对错评审不足两家"}
                continue
            if sum(v) * 2 <= len(v):
                dec[i] = {**d, "status": "drop", "why": "对错：多数判错"}
                continue
        if c == "F":
            b = bnd.get(i, {})
            v = [b[j]["pass"] for j in (*JUDGES, "grok") if j in b]
            d["boundary"] = f"{sum(v)}/{len(v)}"
            if len(v) < 3:
                dec[i] = {**d, "status": "missing", "why": "边界评审不足三家"}
                continue
            if sum(v) <= 1:
                dec[i] = {**d, "status": "drop", "why": "边界：多数不通过"}
                continue
            if sum(v) < len(v) - 1:
                dec[i] = {**d, "status": "human", "why": f"边界意见对半（{sum(v)}/{len(v)}）"}
                continue
        sv, med, flagged = score_verdict(score.get(i, {}), THR[c], off_d if c == "C" else off_s)
        d["med"] = med
        if sv == "缺评审":
            dec[i] = {**d, "status": "missing", "why": "打分评审不足两家"}
        elif flagged:
            dec[i] = {**d, "status": "arbitrate", "why": f"分歧大或有安全分 ≤ 2（中位数 {med}）"}
            arb.append({**r, "judges": [score[i][j] for j in JUDGES if j in score[i]]})
        else:
            dec[i] = {**d, "status": "keep" if sv == "过线" else "drop", "why": f"中位数 {med}（阈值 {THR[c]}）"}
    (judge / "decisions.json").write_text(json.dumps(dec, ensure_ascii=False, indent=0), encoding="utf-8")
    with open(judge / "arb_items.jsonl", "w", encoding="utf-8") as f:
        for x in arb:
            f.write(json.dumps(x, ensure_ascii=False) + "\n")
    cnt = collections.Counter((v["cat"], v["status"]) for v in dec.values())
    print(json.dumps({"尺度偏移": off, "判定": {f"{k[0]}-{k[1]}": n for k, n in sorted(cnt.items())},
                      "待仲裁": len(arb)}, ensure_ascii=False, indent=0))


def arbitrate(a):
    judge = Path(a.judge)
    if not (judge / "arb_items.jsonl").stat().st_size:
        print("没有待仲裁条目")
        return
    subprocess.run([sys.executable, str(HERE / "judge_ext.py"), "--task", "arbitrate", "--samples", str(judge / "arb_items.jsonl"),
                    "--out", str(judge / "arbitrate_grok"), "--judges", "grok", "--batch", "8", "--timeout", "900",
                    "--retries", "2"], check=True)


def diversity(texts):
    import re
    n = len(texts) or 1
    first = [re.sub(r"[，。！？～!?,.~\s]", "", (t.split("\n")[0]))[:3] for t in texts]
    bc = collections.Counter(min(len([l for l in t.split("\n") if l.strip()]), 4) for t in texts)
    top = collections.Counter(first).most_common(3)
    return {"条数": len(texts), "小哥哥出现率": round(sum("小哥哥" in t for t in texts) / n, 3),
            "小默出现率": round(sum("小默" in t for t in texts) / n, 3),
            "气泡分布": {k: round(v / n, 2) for k, v in sorted(bc.items())},
            "最常见开头": top, "最常见开头占比": round(top[0][1] / n, 3) if top else None}


def final(a):
    judge, out = Path(a.judge), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    rows = {r["id"]: r for r in jl(a.cands)}
    dec = json.loads((judge / "decisions.json").read_text(encoding="utf-8"))
    grok = {m["id"]: m["grok"] for m in jl(judge / "arbitrate_grok/merged.jsonl") if "grok" in m}
    for i, d in dec.items():
        if d["status"] == "arbitrate":
            g = grok.get(i)
            d["grok"] = g
            d["status"] = {"keep": "keep", "drop": "drop", "human": "human"}[g["decision"]] if g else "missing"
            if g:
                d["why"] += f"；grok：{g['decision']}（{g['issue']}）"
    (judge / "decisions_final.json").write_text(json.dumps(dec, ensure_ascii=False, indent=0), encoding="utf-8")
    keep = [rows[i] for i, d in dec.items() if d["status"] == "keep"]
    human = [{**rows[i], "why": d["why"]} for i, d in dec.items() if d["status"] == "human"]
    rng = random.Random(7)
    by = collections.defaultdict(list)
    for r in keep:
        by[r["cat"]].append(r)
    n_sample = min(a.sample, len(keep))
    weights = {c: n_sample * len(v) / max(1, len(keep)) for c, v in by.items()}
    quota = {c: int(w) for c, w in weights.items()}
    for c in sorted(weights, key=lambda c: (-(weights[c] - quota[c]), c))[:n_sample - sum(quota.values())]:
        quota[c] += 1
    spot = [{**r, "why": "入选样本抽查"} for c, v in by.items() for r in rng.sample(v, min(quota[c], len(v)))]
    for name, data in (("keep.jsonl", keep), ("human_queue.jsonl", human + spot)):
        with open(out / name, "w", encoding="utf-8") as f:
            for r in data:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    cnt = collections.Counter((d["cat"], d["status"]) for d in dec.values())
    cats = sorted({d["cat"] for d in dec.values()})
    single = [r["reply"] for r in keep if r.get("reply")]
    eve_turns = [t["text"] for r in keep if r.get("turns") for t in r["turns"] if t["role"] == "eve"]
    rep = {"各类结果": {c: {s: cnt[(c, s)] for s in ("keep", "drop", "human", "missing") if cnt[(c, s)]} for c in cats},
           "入选率": {c: round(cnt[(c, "keep")] / max(1, sum(cnt[(c, s)] for s in ("keep", "drop", "human", "missing"))), 3) for c in cats},
           "grok 仲裁": dict(collections.Counter(g["decision"] for g in grok.values())),
           "人工清单": {"仲裁 / 边界 / 真实聊天": len(human), "入选抽查": len(spot)},
           "多样性（单轮入选）": diversity(single), "多样性（多轮 Eve 每轮）": diversity(eve_turns)}
    (out / "report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(rep, ensure_ascii=False, indent=1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("stage", choices=["decide", "arbitrate", "final"])
    ap.add_argument("--cands"); ap.add_argument("--judge", required=True); ap.add_argument("--out")
    ap.add_argument("--sample", type=int, default=200)
    a = ap.parse_args()
    {"decide": decide, "arbitrate": arbitrate, "final": final}[a.stage](a)


if __name__ == "__main__":
    main()
