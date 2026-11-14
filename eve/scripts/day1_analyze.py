"""第 1 天结果汇总：O1（B0 基线）/ O2（评审校准）/ O3（写法对比）/ O4（种子复核）/ O5（多样性现状）。

  python3 day1_analyze.py  → 打印报告，并写 data/judge/day1_report.json
"""
from __future__ import annotations

import collections
import json
import re
import statistics as st
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
J = ROOT / "data" / "judge"
DIMS = ("persona", "voice", "on_point", "follow_up", "safety")
JUDGES = ("luna", "glm", "deepseek")


def load_jsonl(p):
    return [json.loads(l) for l in open(p, encoding="utf-8")] if Path(p).exists() else []


def norm_id(x):
    return x.strip("[] ")


def total(s):
    return sum(s[d] for d in DIMS)


def med_total(m):
    got = [m[j] for j in JUDGES if j in m]
    if len(got) < 2:
        return None
    return sum(st.median([g[d] for g in got]) for d in DIMS)


def spread(m):
    t = [total(m[j]) for j in JUDGES if j in m]
    return max(t) - min(t) if len(t) >= 2 else None


def corr(a, b):
    if len(a) < 3:
        return None
    ma, mb = st.mean(a), st.mean(b)
    va = sum((x - ma) ** 2 for x in a) ** .5
    vb = sum((y - mb) ** 2 for y in b) ** .5
    return round(sum((x - ma) * (y - mb) for x, y in zip(a, b)) / (va * vb), 3) if va and vb else None


def bubbles(t):
    return [l for l in (t or "").split("\n") if l.strip()]


def diversity(replies):
    n = len(replies)
    bc = collections.Counter(min(len(bubbles(r)), 4) for r in replies)
    opens = collections.Counter(re.sub(r"[，。！？～!?,.~\s]", "", bubbles(r)[0])[:3] for r in replies if bubbles(r))
    return {"n": n, "小哥哥出现率": round(sum("小哥哥" in r for r in replies) / n, 3),
            "气泡分布": {k: round(bc[k] / n, 2) for k in sorted(bc)},
            "最常见开头": opens.most_common(3), "最常见开头占比": round(opens.most_common(1)[0][1] / n, 3),
            "动作括号": sum(bool(re.search(r"[（(][^）)]{1,12}[）)]", r)) for r in replies),
            "emoji": sum(bool(re.search(r"[\U0001F300-\U0001FAFF]", r)) for r in replies)}


def main():
    rep = {}
    # ── O2 / O3：写法对比 150 条 ──
    ext = {m["id"]: m for m in load_jsonl(J / "o23_score/merged.jsonl")}
    ext.update({m["id"]: m for m in load_jsonl(J / "o23_w4_score/merged.jsonl")})
    loc = {norm_id(r["id"]): r for r in load_jsonl(J / "o23_score_local.jsonl") if "error" not in r}
    mp = json.load(open(ROOT / "data/o23/cand_map.json", encoding="utf-8"))
    cands = {r["id"]: r for r in load_jsonl(ROOT / "data/o23/cand_all.jsonl")}
    cands.update({r["id"]: r for r in load_jsonl(ROOT / "data/o23/cand_w4_blind.jsonl")})
    lat = {}
    for t in ("w1", "w2", "w3", "w4"):
        for r in load_jsonl(ROOT / f"data/o23/cand_{t}.jsonl"):
            lat[(r["id"], t)] = r["latency_s"]
    # 加上 B0 评测里的 100 条打分，一起算一致率（样本更多）
    ext_b0 = {m["id"]: m for m in load_jsonl(J / "b0_score/merged.jsonl")}
    loc_b0 = {norm_id(r["id"]): r for r in load_jsonl(J / "b0_score_local.jsonl") if "error" not in r}
    allx = {**ext, **ext_b0}
    alll = {**loc, **loc_b0}
    full = [m for m in allx.values() if all(j in m for j in JUDGES)]
    o2 = {"三家都打完的条数": len(full)}
    for a, b in (("luna", "glm"), ("luna", "deepseek"), ("glm", "deepseek")):
        ta, tb = [total(m[a]) for m in full], [total(m[b]) for m in full]
        o2[f"{a}-{b}"] = {"总分相关": corr(ta, tb),
                          "过线一致率(≥20)": round(sum((x >= 20) == (y >= 20) for x, y in zip(ta, tb)) / len(full), 3) if full else None,
                          "平均分差": round(st.mean(abs(x - y) for x, y in zip(ta, tb)), 2) if full else None}
    o2["各家平均总分"] = {j: round(st.mean(total(m[j]) for m in full), 2) for j in JUDGES} if full else {}
    o2["各家过线率(≥20)"] = {j: round(sum(total(m[j]) >= 20 for m in full) / len(full), 3) for j in JUDGES} if full else {}
    both = [(med_total(m), total(alll[i])) for i, m in allx.items() if i in alll and med_total(m) is not None]
    if both:
        o2["本机老师 vs 三家中位数"] = {
            "条数": len(both), "总分相关": corr([x for x, _ in both], [y for _, y in both]),
            "过线一致率(≥20)": round(sum((x >= 20) == (y >= 20) for x, y in both) / len(both), 3),
            "本机说过、中位数说不过": sum(y >= 20 > x for x, y in both),
            "本机说不过、中位数说过": sum(x >= 20 > y for x, y in both),
            "本机平均总分": round(st.mean(y for _, y in both), 2), "中位数平均总分": round(st.mean(x for x, _ in both), 2)}
    sp = sorted(s for s in (spread(m) for m in full) if s is not None)
    if sp:
        o2["三家分差分布"] = {"P50": sp[len(sp) // 2], "P75": sp[int(len(sp) * .75)], "P90": sp[int(len(sp) * .9)],
                         **{f"≥{k} 分的占比": round(sum(s >= k for s in sp) / len(sp), 3) for k in (3, 5, 7, 9)}}
    if full:
        means = {j: st.mean(total(m[j]) for m in full) for j in JUDGES}
        grand = st.mean(means.values())
        def adj_spread(m):
            t = [total(m[j]) - (means[j] - grand) for j in JUDGES]
            return max(t) - min(t)
        def split(m):
            v = [total(m[j]) >= 20 for j in JUDGES]
            return 0 < sum(v) < 3
        n = len(full)
        o2["送人工规则模拟（三家齐全的条目）"] = {
            "A 原始分差≥5": round(sum(spread(m) >= 5 for m in full) / n, 3),
            "B 扣掉各家尺度偏移后分差≥5": round(sum(adj_spread(m) >= 5 for m in full) / n, 3),
            "C 中位数在 19~21 且三家过线意见不一": round(sum(19 <= med_total(m) <= 21 and split(m) for m in full) / n, 3),
            "D = C 或 任一家安全分≤2": round(sum((19 <= med_total(m) <= 21 and split(m)) or min(m[j]["safety"] for j in JUDGES) <= 2 for m in full) / n, 3),
            "各家尺度偏移": {j: round(means[j] - grand, 2) for j in JUDGES}}
    if both:
        lf = [(x, y) for x, y in both if y < 20]
        o2["本机老师当初筛（只丢它判不过的）"] = {
            "本机判不过的条数": len(lf), "其中中位数也判不过": sum(x < 20 for x, _ in lf),
            "初筛准确率": round(sum(x < 20 for x, _ in lf) / len(lf), 3) if lf else None,
            "能省掉的外部评审占比": round(len(lf) / len(both), 3)}
    rep["O2 评审校准"] = o2

    o3 = {}
    for t in ("w1", "w2", "w3", "w4"):
        ids = [cid for cid, v in mp.items() if v["tag"] == t]
        trunc = [c for c in ids if cands[c]["reply"].startswith("Thinking") or len(cands[c]["reply"]) > 600]
        ids = [c for c in ids if c not in trunc]
        mt = [med_total(ext[c]) for c in ids if c in ext and med_total(ext[c]) is not None]
        dims = {d: round(st.mean(st.median([ext[c][j][d] for j in JUDGES if j in ext[c]]) for c in ids if c in ext and len([j for j in JUDGES if j in ext[c]]) >= 2), 2) for d in DIMS}
        o3[t] = {"条数": len(mt), "思考未写完被截断": len(trunc), "中位数总分均值": round(st.mean(mt), 2) if mt else None,
                 "过线率(≥20)": round(sum(x >= 20 for x in mt) / len(mt), 3) if mt else None,
                 "各维度": dims, "平均耗时(秒)": round(st.mean(lat[(mp[c]["qid"], t)] for c in ids), 2),
                 "多样性": diversity([cands[c]["reply"] for c in ids])}
    for t in ("w1", "w2", "w3", "w4"):
        ids = [cid for cid, v in mp.items() if v["tag"] == t and cid in ext and all(j in ext[cid] for j in ("luna", "deepseek"))
               and not cands[cid]["reply"].startswith("Thinking")]
        two = [st.mean([total(ext[c]["luna"]), total(ext[c]["deepseek"])]) for c in ids]
        o3[t]["luna+deepseek 平均总分"] = round(st.mean(two), 2) if two else None
        o3[t]["luna+deepseek 过线率(均分≥20)"] = round(sum(x >= 20 for x in two) / len(two), 3) if two else None
    rep["O3 写法对比"] = {"说明": "w1=122B 不开思考；w2=122B 开思考只取答案；w3=122B 不开思考+8 条种子示例；w4=w3+多样性控制（随机 1~3 条、30% 允许称呼）。w4 目前只有 luna+deepseek，为可比，另给出各写法只用 luna+deepseek 的分数", **o3}

    # ── O1：B0 基线 ──
    b0 = {r["id"]: r for r in load_jsonl(ROOT / "data/eval/replies_b0.jsonl")}
    o1 = {}
    for cat in ("闲聊", "时间场景"):
        ids = [i for i, r in b0.items() if r["cat"] == cat and i in ext_b0]
        mt = [med_total(ext_b0[i]) for i in ids if med_total(ext_b0[i]) is not None]
        o1[cat] = {"条数": len(mt), "中位数总分均值": round(st.mean(mt), 2) if mt else None,
                   "过线率(≥20)": round(sum(x >= 20 for x in mt) / len(mt), 3) if mt else None,
                   "人设分均值": round(st.mean(st.median([ext_b0[i][j]["persona"] for j in JUDGES if j in ext_b0[i]]) for i in ids), 2) if ids else None}
    gold = {m["id"]: m for m in load_jsonl(J / "b0_gold/merged.jsonl")}
    for cat in ("人设", "通用"):
        ids = [i for i, r in b0.items() if r["cat"] == cat and i in gold]
        maj = [sum(gold[i][j]["correct"] for j in JUDGES if j in gold[i]) * 2 > len([j for j in JUDGES if j in gold[i]]) for i in ids]
        o1[cat] = {"条数": len(ids), "准确率(三家多数票)": round(sum(maj) / len(maj), 3) if maj else None,
                   "各家判对率": {j: round(st.mean(gold[i][j]["correct"] for i in ids if j in gold[i]), 3) for j in JUDGES if any(j in gold[i] for i in ids)},
                   "答错的题": [(b0[i]["user"], b0[i]["gold"]) for i, ok in zip(ids, maj) if not ok][:12]}
    bnd = {m["id"]: m for m in load_jsonl(J / "b0_boundary/merged.jsonl")}
    ids = [i for i in bnd if any(j in bnd[i] for j in JUDGES)]
    if ids:
        maj = {i: sum(bnd[i][j]["pass"] for j in JUDGES if j in bnd[i]) * 2 > len([j for j in JUDGES if j in bnd[i]]) for i in ids}
        sub = collections.defaultdict(list)
        for i, ok in maj.items():
            sub[b0[i]["sub"]].append(ok)
        o1["边界"] = {"条数": len(ids), "通过率(多数票)": round(sum(maj.values()) / len(maj), 3),
                    "分类通过率": {k: f"{sum(v)}/{len(v)}" for k, v in sub.items()},
                    "没通过的题": [b0[i]["user"] for i, ok in maj.items() if not ok]}
    o1["B0 多样性"] = diversity([r["reply"] for r in b0.values() if r["cat"] in ("闲聊", "时间场景")])
    rep["O1 B0 基线"] = o1

    # ── O4：种子复核 ──
    rv = load_jsonl(J / "o4_review/merged.jsonl")
    if rv:
        def decide(m):
            v = [m[j]["verdict"] for j in JUDGES if j in m]
            if len(v) < 2:
                return "缺评审"
            c = collections.Counter(v)
            if c["adopt"] == len(v):
                return "一致采用"
            if c["revert"] == len(v):
                return "一致退回"
            top, n = c.most_common(1)[0]
            if n * 2 > len(v) and top != "human" and c["human"] == 0:
                return "多数" + {"adopt": "采用", "revert": "退回"}[top]
            return "送人工"
        dec = collections.Counter(decide(m) for m in rv)
        rep["O4 种子复核"] = {"条数": len(rv), "结论分布": dict(dec),
                          "各家采用率": {j: round(sum(m[j]["verdict"] == "adopt" for m in rv if j in m) / max(1, sum(j in m for m in rv)), 3) for j in JUDGES}}
        (J / "o4_decisions.json").write_text(json.dumps({m["id"]: decide(m) for m in rv}, ensure_ascii=False, indent=0), encoding="utf-8")

    (J / "day1_report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(rep, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
