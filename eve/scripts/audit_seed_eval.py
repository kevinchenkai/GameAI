"""隔离全部种子用户轮次与评测题；只在 GPU 服务器本地运行。"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

from m2_filter import embed

ROOT = Path(__file__).resolve().parent.parent
INPUTS = ("data/build/seed_sft.v3.jsonl", "data/build/seed_dlg.v3.jsonl", "data/eval/eval_v1.jsonl")


def source_hashes():
    return {p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest() for p in INPUTS}


def main():
    texts, owners = [], []
    for name in INPUTS[:2]:
        for r in map(json.loads, (ROOT / name).read_text().splitlines()):
            if r.get("status") != "ok":
                continue
            users = {r[k] for k in ("user", "user_v2", "user_v3") if r.get(k)}
            for k in ("turns", "turns_v2", "turns_v3"):
                users.update(t["text"] for t in r.get(k, []) if t["role"] == "user")
            for t in sorted(users):
                texts.append(t)
                owners.append(r["id"])
    ev = [json.loads(l) for l in (ROOT / INPUTS[2]).read_text().splitlines()]
    sim = embed(texts) @ embed([r["user"] for r in ev]).T
    values, indices = sim.max(dim=1)
    excluded = {}
    for owner, text, value, index in zip(owners, texts, values.tolist(), indices.tolist()):
        if value > .85 and value > excluded.get(owner, {}).get("similarity", 0):
            excluded[owner] = {"eval_id": ev[index]["id"], "user": text, "similarity": value}
    report = {"source_sha256": source_hashes(), "model": "/home/share/game/seasun/models/bge-m3",
              "threshold": .85, "checked_user_variants": len(texts), "excluded": excluded}
    out = ROOT / "data/eval/seed_eval_exclusions.json"
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(json.dumps({"checked_user_variants": len(texts), "excluded_seeds": len(excluded)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
