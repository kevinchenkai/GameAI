"""老师模型客户端（本机 vLLM，OpenAI 兼容接口）。支持 JSON Schema 约束输出 + 并发。"""
from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path

import httpx
import yaml

TEACHER_URL = os.environ.get("TEACHER_URL", "http://127.0.0.1:8001/v1/chat/completions")
TEACHER_MODEL = os.environ.get("TEACHER_MODEL", "teacher")
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "web"))


def persona_card_text() -> str:
    """把 persona.yaml 原样给老师看（去掉注释），老师按它改写 / 生成。"""
    data = yaml.safe_load((ROOT / "persona" / "persona.yaml").read_text(encoding="utf-8"))
    return yaml.safe_dump(data, allow_unicode=True, sort_keys=False, width=200)


async def chat_json(cli: httpx.AsyncClient, system: str, user: str, schema: dict,
                    temperature: float = 0.7, max_tokens: int = 2048, retries: int = 3) -> dict | None:
    body = {
        "model": TEACHER_MODEL,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        "temperature": temperature, "max_tokens": max_tokens,
        "chat_template_kwargs": {"enable_thinking": False},
        "response_format": {"type": "json_schema", "json_schema": {"name": "out", "schema": schema}},
    }
    for i in range(retries):
        try:
            r = await cli.post(TEACHER_URL, json=body, timeout=300)
            r.raise_for_status()
            return json.loads(r.json()["choices"][0]["message"]["content"])
        except Exception as e:  # noqa: BLE001
            if i == retries - 1:
                print(f"[teacher] failed: {e!r}", file=sys.stderr, flush=True)
                return None
            await asyncio.sleep(2 * (i + 1))
    return None


async def run_all(items, worker, concurrency: int = 32):
    sem = asyncio.Semaphore(concurrency)
    done = 0
    async with httpx.AsyncClient() as cli:
        async def one(it):
            nonlocal done
            async with sem:
                res = await worker(cli, it)
            done += 1
            if done % 50 == 0:
                print(f"  {done}/{len(items)}", flush=True)
            return res
        return await asyncio.gather(*(one(it) for it in items))
