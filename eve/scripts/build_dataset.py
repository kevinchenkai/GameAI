"""M2 环节⑨：组装训练集 / 验证集（LLaMA-Factory sharegpt 格式）。

  python3 build_dataset.py --keep ../data/m2/selected/keep.jsonl --human ../data/m2/human_review.json --out ../data/sft/eve_v1

来源：种子 v3（单轮 310 + 多轮 42，34 处分歧按人工结论）+ M2 入选 + 人工清单里判「保留」的。
按 PLAN_FINAL 收齐各类条数：超出时先剔除让「小哥哥」超标的，再按中位数分从高到低取。
系统提示词由 build_system_prompt(时间, 记忆) 现场生成（训练和上线同一个函数）；生成时给老师的提示（标准答案等）不进训练数据。
输出：<out>/train.json、val.json、dataset_info.json、report.json
"""
from __future__ import annotations

import argparse
import collections
import datetime as dt
import json
import hashlib
import random
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT / "web"))
sys.path.insert(0, str(HERE))
import prompt as P  # noqa: E402
from m2_items import PLAN_FINAL, rand_time  # noqa: E402

CALL_MAX = 0.30


def normalize_address_openings(rows, human):
    """只去掉带明确分隔符的高频呼语；不改人工保留、真实聊天或记忆纠正条目。"""
    from m2_select import diversity
    changes = []
    prefix = re.compile(r"^小哥哥(?:[，,、：:！!～~ \t]+(?=\S)|(?=你))")
    def opening(text):
        return re.sub(r"[，。！？～!?,.~\s]", "", text.split("\n")[0])[:3]
    groups = {"单轮": [], "多轮每轮": []}
    protected_seeds = {r["id"] for r in rows if r["cat"] == "S"
                       and any(v == "keep" and (i == "r-" + r["id"] or i.startswith("r-" + r["id"] + "-"))
                               for i, v in human.items())}
    for r in rows:
        if r.get("turns"):
            group = "多轮每轮" if len(r["turns"]) > 2 else "单轮"
            groups[group].extend((r, t, "text", i) for i, t in enumerate(r["turns"]) if t["role"] == "eve")
        else:
            groups["单轮"].append((r, r, "reply", 1))
    for group, turns in groups.items():
        target = int(len(turns) * .05)
        n = sum(opening(t[k]) == "小哥哥" for _, t, k, _ in turns)
        candidates = [(r, t, k, i) for r, t, k, i in turns
                      if r["id"] not in protected_seeds and r.get("src") != "real" and human.get(r["id"]) != "keep"
                      and not (r["cat"] == "D" and r.get("sub") == "纠正") and prefix.match(t[k])]
        random.Random(20261112).shuffle(candidates)
        for r, t, k, i in candidates:
            if n <= target:
                break
            old = t[k]
            new = prefix.sub("", old, count=1)
            if opening(new) == "小哥哥":
                continue
            t[k] = new
            n -= 1
            changes.append({"id": r["id"], "turn": i, "group": group, "before": old, "after": t[k]})
        metrics = diversity([t[k] for _, t, k, _ in turns])
        if metrics["最常见开头"][0][1] > target:
            raise SystemExit(f"{group}开头重复率仍超标，请补充数据：{metrics['最常见开头']}")
    return changes


def jl(p):
    p = Path(p)
    return [json.loads(l) for l in open(p, encoding="utf-8")] if p.exists() else []


def seeds(human: dict, rng: random.Random):
    out = []
    for x in jl(ROOT / "data/build/seed_sft.v3.jsonl"):
        if x.get("status") != "ok":
            continue
        # O4 送人工的 34 处：v3 暂用原文；人工判 keep 则换成改后版本（v2）
        eve = x["eve_v2"] if human.get("r-" + x["id"]) == "keep" else x["eve_v3"]
        user = x["user_v2"] if human.get("r-" + x["id"] + "-u") == "keep" else x["user_v3"]
        out.append({"id": x["id"], "cat": "S", "user": user, "reply": eve, "time": rand_time(rng)})
    for x in jl(ROOT / "data/build/seed_dlg.v3.jsonl"):
        if x.get("status") != "ok":
            continue
        turns = []
        for i, (a, b) in enumerate(zip(x["turns"], x["turns_v2"])):
            t = x["turns_v3"][i]["text"]
            if human.get(f"r-{x['id']}-{i}") == "keep":
                t = b["text"]
            turns.append({"role": a["role"], "text": t})
        while turns and turns[0]["role"] != "user":  # sharegpt 要求用户先说
            turns.pop(0)
        merged = []
        for t in turns:
            if merged and merged[-1]["role"] == t["role"]:
                merged[-1]["text"] += "\n" + t["text"]
            else:
                merged.append(dict(t))
        if merged and merged[-1]["role"] == "user":
            merged.pop()
        if len(merged) >= 2:
            out.append({"id": x["id"], "cat": "S", "turns": merged, "time": rand_time(rng)})
    return out


def to_sharegpt(r, persona):
    now = dt.datetime.fromisoformat(r["time"]).replace(tzinfo=P.TZ)
    system = P.build_system_prompt(persona, now, r.get("memory"))
    if r.get("turns"):
        conv = [{"from": "human" if t["role"] == "user" else "gpt", "value": t["text"]} for t in r["turns"]]
    else:
        conv = [{"from": "human", "value": r["user"]}, {"from": "gpt", "value": r["reply"]}]
    return {"id": r["id"], "cat": r["cat"], "system": system, "conversations": conv}


def fill_quota(rows, n, rng):
    """先按中位数分排序；「小哥哥」出现率超 30% 时优先剔除含称呼的。"""
    def opens_call(r):  # 「小哥哥」开头的占比目标 ≤ 5%，有富余时排到后面
        t = r.get("reply") or next((t["text"] for t in r.get("turns") or [] if t["role"] == "eve"), "")
        return t.strip().startswith("小哥哥")
    rows = sorted(rows, key=lambda r: (opens_call(r), -(r.get("med") or 0), rng.random()))
    if len(rows) <= n:
        return rows
    def has_call(r):
        return "小哥哥" in (r.get("reply") or "") or any("小哥哥" in t["text"] for t in r.get("turns") or [] if t["role"] == "eve")
    call = [r for r in rows if has_call(r)]
    nocall = [r for r in rows if not has_call(r)]
    k_call = min(len(call), int(n * CALL_MAX))
    pick = call[:k_call] + nocall[: n - k_call]
    if len(pick) < n:
        pick += call[k_call: k_call + n - len(pick)]
    return pick


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--keep", required=True); ap.add_argument("--human", default="")
    ap.add_argument("--decisions", default="", help="decisions_final.json，用来带上中位数分")
    ap.add_argument("--out", required=True); ap.add_argument("--val", type=int, default=200)
    ap.add_argument("--seed", type=int, default=20261112)
    ap.add_argument("--preview", action="store_true", help="仅写 report.json，允许待人工审核或配比未齐；不生成可训练文件")
    ap.add_argument("--filtered-candidates", default="", help="逐轮隔离过滤后的候选 JSONL，必须带同名 .audit.json")
    a = ap.parse_args()
    rng = random.Random(a.seed)
    persona = P.load_persona()
    human = json.loads(Path(a.human).read_text(encoding="utf-8")) if a.human and Path(a.human).exists() else {}
    dec = {}
    for p in filter(None, a.decisions.split(",")):
        dec.update(json.loads(Path(p).read_text(encoding="utf-8")))
    keeps = a.keep.split(",")  # 可以给多个（全量 + 补缺口）
    keep = [r for k in keeps for r in jl(k)]
    hq = {r["id"]: r for k in keeps for r in jl(Path(k).with_name("human_queue.jsonl"))}
    review_ids = set(hq) | {r["id"] for r in jl(ROOT / "data/build/o4_human_review.jsonl")}
    pending = sorted(i for i in review_ids if human.get(i) not in ("keep", "drop"))
    if pending and not a.preview:
        raise SystemExit(f"尚有 {len(pending)} 条人工审核未完成；用 --preview 只查看组装报告")
    keep_ids = {r["id"] for r in keep}
    for i, h in human.items():  # 人工清单里判保留的（入选抽查本来就在 keep 里；判丢弃的要剔掉）
        if h == "keep" and i in hq and i not in keep_ids:
            keep.append(hq[i])
    candidate_audit = None
    if a.filtered_candidates:
        cp = Path(a.filtered_candidates)
        candidate_audit = json.loads(cp.with_suffix(".audit.json").read_text())
        assert candidate_audit["eval_scope"] == "all_user_turns"
        assert candidate_audit["eval_similarity_threshold"] <= .85
        assert candidate_audit["candidate_sha256"] == hashlib.sha256(cp.read_bytes()).hexdigest()
        assert candidate_audit["eval_sha256"] == hashlib.sha256((ROOT / "data/eval/eval_v1.jsonl").read_bytes()).hexdigest()
        allowed = {r["id"] for r in jl(cp) if not r["drop"]}
        keep = [r for r in keep if r["id"] in allowed]
    elif not a.preview:
        raise SystemExit("正式组装须提供 --filtered-candidates 及逐轮隔离审计，避免漏检多轮后续问句")
    from m2_filter import memory_conflict  # 过滤规则后补的（记忆与异地冲突），对已入选的再查一遍
    keep = [r for r in keep if human.get(r["id"]) != "drop" and not memory_conflict(r)]
    for r in keep:
        r["med"] = (dec.get(r["id"]) or {}).get("med")
    by = collections.defaultdict(list)
    for r in keep:
        by[r["cat"]].append(r)
    from audit_seed_eval import source_hashes
    isolation_path = ROOT / "data/eval/seed_eval_exclusions.json"
    if not isolation_path.exists():
        raise SystemExit("请先在服务器运行 audit_seed_eval.py，隔离种子与评测题")
    isolation = json.loads(isolation_path.read_text(encoding="utf-8"))
    if isolation.get("source_sha256") != source_hashes():
        raise SystemExit("种子或评测集已有变化，请重跑 audit_seed_eval.py")
    seed_excluded = isolation["excluded"]
    final = [r for r in seeds(human, rng) if r["id"] not in seed_excluded]
    for c, n in PLAN_FINAL.items():
        final += fill_quota(by.get(c, []), n, rng)
    counts = collections.Counter(r["cat"] for r in final)
    gaps = {c: n - counts[c] for c, n in PLAN_FINAL.items() if counts[c] < n}
    ids = [r["id"] for r in final]
    if len(ids) != len(set(ids)):
        raise SystemExit("入选数据有重复 id，停止组装")
    if gaps and not a.preview:
        raise SystemExit(f"类别配比尚未收齐：{gaps}；用 --preview 只查看组装报告")
    address_changes = normalize_address_openings(final, human)
    data = [to_sharegpt(r, persona) for r in final]
    rng.shuffle(data)
    # 验证集：按类别分层
    val, train, per = [], [], collections.Counter()
    if not 0 < a.val < len(data):
        raise SystemExit("验证集大小必须在 1 和数据总量减 1 之间")
    weights = {c: a.val * n / len(data) for c, n in counts.items()}
    quota = {c: int(w) for c, w in weights.items()}
    for c in sorted(weights, key=lambda c: (-(weights[c] - quota[c]), c))[:a.val - sum(quota.values())]:
        quota[c] += 1
    for d in data:
        (val if per[d["cat"]] < quota[d["cat"]] else train).append(d)
        per[d["cat"]] += 1
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    if a.preview and any((out / n).exists() for n in ("train.json", "val.json", "dataset_info.json")):
        raise SystemExit("预览目录已有训练文件，请另选目录以免混淆")
    if not a.preview:
        for name, rows in (("train", train), ("val", val)):
            (out / f"{name}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=0), encoding="utf-8")
    (out / "address_normalization.json").write_text(json.dumps(address_changes, ensure_ascii=False, indent=1), encoding="utf-8")
    info = {f"eve_{n}": {"file_name": f"{n}.json", "formatting": "sharegpt",
                         "columns": {"messages": "conversations", "system": "system"}} for n in ("train", "val")}
    if not a.preview:
        (out / "dataset_info.json").write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding="utf-8")
    from m2_select import diversity
    single = [d["conversations"][1]["value"] for d in data if len(d["conversations"]) == 2]
    multi = [c["value"] for d in data if len(d["conversations"]) > 2 for c in d["conversations"] if c["from"] == "gpt"]
    rep = {"训练集": len(train), "验证集": len(val), "各类": dict(collections.Counter(d["cat"] for d in data)),
           "多样性（单轮）": diversity(single), "多样性（多轮每轮）": diversity(multi),
           "缺口": gaps, "待人工审核": len(pending), "待审ID": pending,
           "评测隔离剔除种子": len(seed_excluded),
           "称呼开头规范化": len(address_changes),
           "候选逐轮隔离审计": candidate_audit,
           "状态": "预览（未生成训练文件）" if a.preview else "人工审核完成，已组装"}
    (out / "report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(rep, ensure_ascii=False))


if __name__ == "__main__":
    main()
