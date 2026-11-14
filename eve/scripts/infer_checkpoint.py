"""GPU3 本地离线评测；与 B0 使用同一人设提示词、题目和采样参数。"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "web"))
import prompt as P


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--tag", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    from transformers import AutoTokenizer
    from vllm import LLM, SamplingParams
    rows = [json.loads(l) for l in (ROOT / "data/eval/eval_v1.jsonl").read_text().splitlines()]
    tok = AutoTokenizer.from_pretrained(a.model, local_files_only=True)
    persona = P.load_persona()
    prompts = [tok.apply_chat_template([
        {"role": "system", "content": P.build_system_prompt(persona, dt.datetime.fromisoformat(r["time"]).replace(tzinfo=P.TZ))},
        {"role": "user", "content": r["user"]}], tokenize=False, add_generation_prompt=True, enable_thinking=False) for r in rows]
    llm = LLM(model=a.model, trust_remote_code=True, gpu_memory_utilization=.8,
              max_model_len=4096, max_num_seqs=32, enforce_eager=True, seed=20261113)
    outputs = llm.generate(prompts, SamplingParams(temperature=.8, top_p=.9, max_tokens=300), use_tqdm=False)
    assert len(outputs) == len(rows) == 200
    result = [{**r, "tag": a.tag, "reply": o.outputs[0].text.strip(), "finish_reason": o.outputs[0].finish_reason} for r, o in zip(rows, outputs)]
    assert all(r["reply"] for r in result)
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in result))
    print(json.dumps({"tag": a.tag, "answers": len(result), "truncated": sum(r["finish_reason"] == "length" for r in result)}))


if __name__ == "__main__":
    main()
