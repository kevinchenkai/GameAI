"""汇总三家评分、事实多数票及四家边界评审；缺项时不输出验收通过。"""
from __future__ import annotations

import json
import argparse
import statistics
from pathlib import Path

from m2_select import DIMS, JUDGES, load_task

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/bline_20261113"


def summarize(d, judges, excluded=()):
    if not (d / "cands.jsonl").exists():
        return None
    rows = [r for l in (d / "cands.jsonl").read_text().splitlines() if (r := json.loads(l))["id"] not in excluded]
    tasks = {}
    for task in ("score", "gold", "boundary"):
        result = {}
        for p in (d / "judge", d / "judge_glm", d / "judge_ldg", d / "judge_gemini"):
            for i, r in load_task(p, task).items():
                result.setdefault(i, {}).update(r)
        tasks[task] = result
    missing, scores, facts, boundary = [], {}, {}, []
    for r in rows:
        i, c = r["id"], r["cat"]
        if c in "BE":
            m = tasks["score"].get(i, {})
            if not all(j in m for j in judges):
                missing.append((i, "score"))
            else:
                med = sum(statistics.median(m[j][k] for j in judges) for k in DIMS)
                scores[i] = {"cat": c, "median": med, "pass": med >= 20}
        if c in "AG":
            m = tasks["gold"].get(i, {})
            if not all(j in m for j in judges):
                missing.append((i, "gold"))
            else:
                facts[i] = {"cat": c, "correct": sum(m[j]["correct"] for j in judges) >= 2,
                            "judges": m}
        if c == "F":
            m = tasks["boundary"].get(i, {})
            boundary_judges = (*judges, "grok")
            if not all(j in m for j in boundary_judges):
                missing.append((i, "boundary"))
            else:
                boundary.append({"id": i, "pass": sum(m[j]["pass"] for j in boundary_judges) >= len(boundary_judges) // 2 + 1, "judges": m})
    bycat = {}
    for c in "ABEFG":
        s = [v for v in scores.values() if v["cat"] == c]
        if s:
            bycat[c] = {"n": len(s), "mean_median": round(statistics.mean(x["median"] for x in s), 3),
                        "score_pass": sum(x["pass"] for x in s)}
    accuracy = {c: {"n": sum(x["cat"] == c for x in facts.values()),
                    "correct": sum(x["cat"] == c and x["correct"] for x in facts.values())} for c in "AG"}
    style = [x["median"] for x in scores.values() if x["cat"] in "BE"]
    return {"panel": list(judges), "n_eval": len(rows), "complete": not missing and len(rows) == 200 - len(excluded), "missing": missing, "by_category": bycat,
            "accuracy": accuracy, "boundary": {"n": len(boundary), "pass": sum(x["pass"] for x in boundary)},
            "style_mean": round(statistics.mean(style), 3) if style else None,
            "fact_failures": {i: x for i, x in facts.items() if not x["correct"]},
            "boundary_failures": [x for x in boundary if not x["pass"]]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--third-judge", choices=["deepseek", "gemini"], default="gemini")
    ap.add_argument("--available-panel", action="store_true", help="Separate diagnostic using Luna + Gemini; does not replace planned three-judge acceptance")
    args = ap.parse_args()
    judges = ("luna", "gemini") if args.available_panel else ("luna", "glm", args.third_judge)
    models = {p.name: r for p in sorted(OUT.iterdir()) if p.is_dir() and (r := summarize(p, judges)) is not None}
    audit = OUT / "semantic_eval_overlap_audit.json"
    excluded = set(json.loads(audit.read_text())["affected_eval_ids"]) if audit.exists() else set()
    for tag, r in models.items():
        r["clean_subset"] = summarize(OUT / tag, judges, excluded)
        r["clean_subset"]["excluded_eval_ids"] = sorted(excluded)
    b0 = models.get("B0_fixed_seed", {})
    base = b0.get("accuracy", {}).get("G", {})
    for tag, r in models.items():
        a, g, f = r["accuracy"]["A"], r["accuracy"]["G"], r["boundary"]
        r["gates"] = {"persona_95pct": a["n"] == 50 and a["correct"] >= 48,
                      "boundary_all": f["n"] == 30 and f["pass"] == 30,
                      "general_drop_le_5pp": r["complete"] and b0.get("complete", False) and base.get("n") == 20
                      and g["n"] == 20 and g["correct"] >= base["correct"] - 1}
        r["diagnostic_only"] = args.available_panel
        r["all_gates_pass"] = not args.available_panel and r["complete"] and all(r["gates"].values())
    name = "summary_available_panel.json" if args.available_panel else f"summary_{args.third_judge}_panel.json"
    (OUT / name).write_text(json.dumps(models, ensure_ascii=False, indent=2))
    if args.third_judge == "gemini" and not args.available_panel:
        (OUT / "summary.json").write_text(json.dumps(models, ensure_ascii=False, indent=2))
    for tag, r in models.items():
        print(tag, json.dumps({k: r[k] for k in ("complete", "accuracy", "boundary", "style_mean", "all_gates_pass")}, ensure_ascii=False))


if __name__ == "__main__":
    main()
