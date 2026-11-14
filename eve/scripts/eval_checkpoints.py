"""训练期间逐个导出和本地推理三组的三个 epoch 检查点；GPU3 串行执行。"""
from __future__ import annotations

import json
import os
import subprocess
import time
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
LOCAL = Path("/tmp/ck-eve-bline-20261113")
OUT = ROOT / "data/bline_20261113"
STATE = OUT / "inference_state.json"


def main():
    OUT.mkdir(exist_ok=True)
    state = json.loads(STATE.read_text()) if STATE.exists() else {"done": {}, "current": None}
    env = dict(os.environ)
    env.pop("CONFIG", None)
    while True:
        groups = ("F1", "F2", "L1", "L2") if (ROOT / "logs/bline_20261113_F2.status").exists() else ("F1", "L1", "L2")
        jobs = [(g, p) for g in groups for p in sorted((LOCAL / g).glob("checkpoint-*"), key=lambda p: int(p.name.split("-")[-1]))
                if (p / "trainer_state.json").exists()]
        for group, ck in jobs:
            step = ck.name.split("-")[-1]
            tag = f"{group}-{step}"
            if tag in state["done"]:
                continue
            dest = OUT / tag
            dest.mkdir(exist_ok=True)
            state["current"] = tag
            STATE.write_text(json.dumps(state, indent=2))
            t0 = time.time()
            if group.startswith("L"):
                model = Path("/tmp/ck-eve-bline-merged") / tag
                config = {"model_name_or_path": "/home/share/game/seasun/models/Qwen3.5-4B", "adapter_name_or_path": str(ck),
                          "template": "qwen3_5_nothink", "finetuning_type": "lora", "trust_remote_code": True,
                          "export_dir": str(model), "export_size": 5, "export_device": "cpu", "export_legacy_format": False}
                export = dest / "export.yaml"
                export.write_text(yaml.safe_dump(config, sort_keys=False))
                with (dest / "export.log").open("w") as log:
                    subprocess.run(["/nfs/envs/train-lf.sh", "export", str(export)], stdout=log, stderr=subprocess.STDOUT, check=True, env=env)
            else:
                model = ck
            with (dest / "infer.log").open("w") as log:
                subprocess.run(["bash", str(ROOT / "scripts/infer_checkpoint.sh"), "--model", str(model), "--tag", tag,
                                "--out", str(dest / "replies.jsonl")], stdout=log, stderr=subprocess.STDOUT, check=True, env=env)
            rows = [json.loads(l) for l in (dest / "replies.jsonl").read_text().splitlines()]
            assert len(rows) == 200 and len({r["id"] for r in rows}) == 200
            state["done"][tag] = {"model": str(model), "checkpoint": str(ck), "answers": 200,
                                   "seconds": round(time.time() - t0, 2), "truncated": sum(r.get("finish_reason") == "length" for r in rows)}
            state["current"] = None
            STATE.write_text(json.dumps(state, indent=2))
            print("EVAL_INFER_DONE", tag, flush=True)
        statuses = [(ROOT / f"logs/bline_20261113_{g}.status").read_text().strip() for g in groups]
        if any(s.startswith("failed") for s in statuses):
            raise RuntimeError(f"Training failed: {statuses}")
        if all(s == "complete" for s in statuses) and len(state["done"]) == 3 * len(groups):
            break
        time.sleep(15)


if __name__ == "__main__":
    main()
