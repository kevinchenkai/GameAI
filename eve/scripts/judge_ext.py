"""外部三家评审（在 Mac 上跑，经 model-bridge 的 batch 子命令）。

  python3 judge_ext.py --task score --samples ../data/o23/cand_all.jsonl --out /abs/new_dir [--cats 闲聊,时间场景]

产物：<out>/merged.jsonl，每行 {id, luna:{...}, glm:{...}, deepseek:{...}}
只允许合成数据 / 语料：样本里带 src=real 的一律拒绝（真实聊天不外发）。
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from judge_rubric import SCHEMAS, item_text, template  # noqa: E402

BRIDGE = Path.home() / ".claude/skills/model-bridge/scripts/call.py"
SPECS = {
    "luna": "codex:gpt-6-luna:low:4:15",
    "glm": "cursor:glm-5p3-flash-high::4:15",
    "deepseek": "cursor:deepseek-v41-flash-1017-low::2:25",
    "gemini": "agy:gemini-3.8-flash-medium::3:15",
    "grok": "grok:grok-4.7:low:3:10",   # M2 起：仲裁 + F 类第四评审；low 档实测与高档同分、最快最省
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--task", required=True, choices=list(SCHEMAS))
    ap.add_argument("--samples", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--cats", default="")
    ap.add_argument("--judges", default="luna,glm,deepseek")
    ap.add_argument("--fill", default="", help="已有的 merged.jsonl：只补跑其中缺这几家评审的条目，结果合并回去")
    ap.add_argument("--concurrency", type=int, default=0, help="覆盖每家的并发数（glm 限流时用 1）")
    ap.add_argument("--batch", type=int, default=0, help="覆盖每家的批大小（多轮对话这类长样本用小批）")
    ap.add_argument("--timeout", type=int, default=0)
    ap.add_argument("--retries", type=int, default=1)
    a = ap.parse_args()
    if "glm" in a.judges.split(","):
        import fcntl
        glm_lock = open("/tmp/eve-glm-judge.lock", "a")
        fcntl.flock(glm_lock, fcntl.LOCK_EX)  # 多批次 / 多实验也只留一个 GLM 调用流
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "requested_models.json").write_text(json.dumps({j: SPECS[j] for j in a.judges.split(",")}, ensure_ascii=False, indent=2))
    rows = [json.loads(l) for l in open(a.samples, encoding="utf-8")]
    if a.cats:
        rows = [r for r in rows if r.get("cat") in a.cats.split(",")]
    if a.fill:
        have = {m["id"]: m for m in map(json.loads, open(a.fill, encoding="utf-8"))}
        need = a.judges.split(",")
        rows = [r for r in rows if any(j not in have.get(r["id"], {}) for j in need)]
        print(f"补跑：{len(rows)} 条缺 {need}", flush=True)
        if not rows:
            return
    if any(r.get("src") == "real" for r in rows):
        raise SystemExit("拒绝：样本里有真实聊天（src=real），按约定不交给外部评审")
    with open(out / "items.jsonl", "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps({"id": r["id"], "text": item_text(a.task, r)}, ensure_ascii=False) + "\n")
    (out / "template.txt").write_text(template(a.task), encoding="utf-8")
    (out / "item.schema.json").write_text(json.dumps(SCHEMAS[a.task], ensure_ascii=False), encoding="utf-8")
    cmd = [sys.executable, str(BRIDGE), "batch", "--items", str(out / "items.jsonl"),
           "--template", str(out / "template.txt"), "--item-schema", str(out / "item.schema.json"),
           "--out", str(out / "bridge"), "--retries", str(a.retries)]
    if a.timeout:
        cmd += ["--timeout", str(a.timeout)]
    for j in a.judges.split(","):
        spec = SPECS[j]
        p = spec.split(":")
        if a.concurrency:
            p[3] = str(a.concurrency)
        if a.batch:
            p[4] = str(a.batch)
        spec = ":".join(p)
        cmd += ["--model-spec", spec]
    print(f"[{a.task}] {len(rows)} 条 → {a.judges}", flush=True)
    proc = subprocess.run(cmd, capture_output=True, text=True)
    (out / "batch.stdout.txt").write_text(proc.stdout + "\n" + proc.stderr, encoding="utf-8")
    print("batch exit", proc.returncode, flush=True)
    merged = {r["id"]: {"id": r["id"]} for r in rows}
    for f in sorted((out / "bridge").glob("*.json")):
        if f.name in ("manifest.json",) or f.name.endswith(".report.json"):
            continue
        judge = next((j for j in SPECS if j in f.stem), None)
        if not judge:
            continue
        data = json.loads(f.read_text(encoding="utf-8"))
        for k, v in data.items():
            if k in merged:
                merged[k][judge] = v
        rep = out / "bridge" / f"{f.stem}.report.json"
        if rep.exists():
            r = json.loads(rep.read_text(encoding="utf-8"))
            print(f"  {judge}: {json.dumps({k: r.get(k) for k in ('completed', 'refused_ids', 'failed_batches', 'stopped', 'calls', 'cost_estimate') if k in r}, ensure_ascii=False)}")
    with open(out / "merged.jsonl", "w", encoding="utf-8") as f:
        for m in merged.values():
            f.write(json.dumps(m, ensure_ascii=False) + "\n")
    if a.fill:
        for k, m in merged.items():
            for j in a.judges.split(","):
                if j in m:
                    have.setdefault(k, {"id": k})[j] = m[j]
        with open(a.fill, "w", encoding="utf-8") as f:
            for m in have.values():
                f.write(json.dumps(m, ensure_ascii=False) + "\n")
        merged = {k: have[k] for k in merged}
    got = {j: sum(j in m for m in merged.values()) for j in a.judges.split(",")}
    print(f"[{a.task}] 完成：{got} / {len(rows)}")
    if any(n < len(rows) for n in got.values()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
