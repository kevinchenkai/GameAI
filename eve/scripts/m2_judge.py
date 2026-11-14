"""M2 环节⑥：外部评审编排（Mac 上跑，经 model-bridge）。

  python3 m2_judge.py --cands ../data/m2/cands.jsonl --out /abs/data/m2/judge

把通过规则过滤的候选分成四种评审任务，三条线并行：
  线 1  luna + deepseek：score（A B D E F G）、dscore（C）、gold（A G）、boundary（F）
  线 2  glm 单独跑：同样四种任务，并发 1、每批 30（O10 限流对策），缺的自动 --fill 补两轮
  线 3  grok：boundary（F 类第四评审）
仲裁（环节⑦）在 m2_select.py 里，等这里跑完再调 grok。
带 src=real 的真实聊天不在这里评（judge_ext 也会拒绝），由 m2_select 交给本机老师 + 人工。
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
TASKS = {  # 任务: (类别, 批大小覆盖)
    "score": ("A,B,D,E,F,G", 0),
    "dscore": ("C", 6),
    "gold": ("A,G", 0),
    "boundary": ("F", 0),
}


def run(args, log):
    with open(log, "a", encoding="utf-8") as f:
        f.write(f"\n$ {' '.join(map(str, args))}\n")
        f.flush()
        t0 = time.time()
        p = subprocess.run([sys.executable, str(HERE / "judge_ext.py"), *map(str, args)], stdout=f, stderr=subprocess.STDOUT)
        f.write(f"[exit {p.returncode}, {time.time() - t0:.0f}s]\n")


def lane(name, jobs, out):
    for task, judges, extra in jobs:
        cats, batch = TASKS[task]
        samples = out / "samples" / f"{task}.jsonl"
        if not samples.stat().st_size:
            continue
        d = out / f"{task}_{name}"
        args = ["--task", task, "--samples", samples, "--out", d, "--judges", judges, "--retries", "2", *extra]
        if batch and name != "glm":
            args += ["--batch", batch]
        if not (d / "merged.jsonl").exists():
            run(args, out / f"lane_{name}.log")
        if name == "glm":  # 限流：缺的补两轮
            for i in range(2):
                run(["--task", task, "--samples", samples, "--out", out / f"{task}_glm_fill{i}", "--judges", "glm",
                     "--fill", d / "merged.jsonl", "--concurrency", "1", "--batch", "30" if task != "dscore" else "10",
                     "--retries", "3"], out / f"lane_{name}.log")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cands", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--lanes", default="ld,glm,grok")
    ap.add_argument("--third-judge", choices=["deepseek", "gemini"], default=None)
    a = ap.parse_args()
    out = Path(a.out)
    if "bline_20261113" in out.parts:
        # B 线：100 道口吻题做五维评分，其余 100 道由 gold / boundary 验收。
        TASKS["score"] = ("B,E", 0)
    policy = HERE.parent / "data/bline_20261113/judge_policy.json"
    third = a.third_judge or (json.loads(policy.read_text())["third_judge"]
                             if "bline_20261113" in out.parts and policy.exists() else "deepseek")
    external_third = third == "gemini" and (out.parent / "gemini_backfill.claimed").exists()
    (out / "samples").mkdir(parents=True, exist_ok=True)
    (out / "panel.json").write_text(json.dumps({"third_judge": third, "external_third_backfill": external_third,
                                                "lanes": a.lanes.split(",")}, indent=2))
    rows = [json.loads(l) for l in open(a.cands, encoding="utf-8")]
    ok = [r for r in rows if not r["drop"] and r.get("src") != "real"]
    for task, (cats, _) in TASKS.items():
        with open(out / "samples" / f"{task}.jsonl", "w", encoding="utf-8") as f:
            for r in ok:
                if r["cat"] in cats.split(","):
                    f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print({t: sum(1 for _ in open(out / "samples" / f"{t}.jsonl")) for t in TASKS}, flush=True)
    lanes = {
        "ld": [(t, "luna" if external_third else "luna," + third, []) for t in TASKS],
        "glm": [(t, "glm", ["--concurrency", "1", "--batch", "30" if t != "dscore" else "10"]) for t in TASKS],
        "grok": [("boundary", "grok", ["--timeout", "900"])],
    }
    ths = [threading.Thread(target=lane, args=(n, lanes[n], out)) for n in a.lanes.split(",")]
    t0 = time.time()
    for t in ths:
        t.start()
    for t in ths:
        t.join()
    from m2_select import load_task
    missing = {}
    for task in TASKS:
        expected = [json.loads(l)["id"] for l in (out / "samples" / f"{task}.jsonl").read_text().splitlines()]
        judges = []
        for name in a.lanes.split(","):
            for job_task, names, _ in lanes[name]:
                if job_task == task:
                    judges.extend(names.split(","))
        scores = load_task(out, task)
        for j in judges:
            n = sum(j not in scores.get(i, {}) for i in expected)
            if n:
                missing[f"{task}/{j}"] = n
    if missing:
        raise SystemExit(f"评审尚未齐全：{missing}；已有结果已保存")
    print(f"评审完成，用时 {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main()
