"""人工抽查页（M2 环节⑧）：http://IP:8188/review

待审 = data/m2/selected/human_queue.jsonl（仲裁判 human、边界对半、真实聊天、入选抽查）
     + data/build/o4_human_review.jsonl（种子改写三家意见不一的 34 处）
结论写到 data/m2/human_review.json：{id: "keep" | "drop"}，build_dataset.py 读它。
"""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import threading
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse
from pydantic import BaseModel

import prompt as P

HERE = Path(__file__).resolve().parent
DATA = Path(os.environ.get("EVE_DATA", HERE.parent / "data"))
QUEUE = Path(os.environ.get("EVE_REVIEW_QUEUE", DATA / "m2/selected/human_queue.jsonl"))
O4 = DATA / "build/o4_human_review.jsonl"
OUT = DATA / "m2/human_review.json"
CAT = {"A": "人设问答", "B": "单轮闲聊", "C": "多轮对话", "D": "记忆与纠正", "E": "时间场景", "F": "边界与关怀", "G": "通用能力"}
_lock = threading.Lock()
router = APIRouter()


def _jl(p: Path):
    if not p.exists():
        return []
    with p.open(encoding="utf-8") as source:
        return [json.loads(line) for line in source if line.strip()]


def _ctx(iso: str) -> str:
    t = dt.datetime.fromisoformat(iso)
    sc = P.load_persona()["scenes"][P.scene_key(t)]
    return f"{t:%m-%d} {P.WEEKDAYS[t.weekday()]} {t:%H:%M} · 她此刻：{sc['summary']}"


def _scope(round_id=""):
    if not round_id:
        return QUEUE, OUT, True, {}
    if not re.fullmatch(r"[a-z0-9_-]{1,64}", round_id):
        raise HTTPException(404, "没有找到这轮样本")
    folder = DATA / "review_rounds" / round_id
    manifest = folder / "manifest.json"
    if not manifest.exists():
        raise HTTPException(404, "没有找到这轮样本")
    meta = json.loads(manifest.read_text())
    if not meta.get("reviewable"):
        raise HTTPException(404, "这轮样本还在准备中")
    return folder / "queue.jsonl", folder / "human_review.json", False, meta


def _items(round_id=""):
    queue, _, include_o4, _ = _scope(round_id)
    out = []
    for r in _jl(queue):
        it = {"id": r["id"], "kind": "m2", "cat": CAT.get(r["cat"], r["cat"]), "why": r.get("why", ""),
              "ctx": _ctx(r["time"]), "gold": r.get("gold") or r.get("expect") or ""}
        if r.get("memory"):
            it["memory"] = P._memory_block(r["memory"])
        it["turns"] = r["turns"] if r.get("turns") else [{"role": "user", "text": r["user"]}, {"role": "eve", "text": r["reply"]}]
        out.append(it)
    for r in _jl(O4) if include_o4 else []:
        out.append({"id": r["id"], "kind": "o4", "cat": "种子改写", "why": f"三家意见不一。编辑理由：{r.get('reason', '')}",
                    "ctx": r.get("context", ""), "speaker": r["speaker"], "old": r["old"], "new": r["new"]})
    return out


def _load(round_id=""):
    _, target, _, _ = _scope(round_id)
    return json.loads(target.read_text(encoding="utf-8")) if target.exists() else {}


@router.get("/api/review/items")
def items(round_id: str = ""):
    _, _, _, meta = _scope(round_id)
    return {"items": _items(round_id), "done": _load(round_id), "title": meta.get("title"), "instructions": meta.get("instructions")}


class Verdict(BaseModel):
    id: str
    verdict: str  # keep / drop / clear


@router.post("/api/review")
def review(v: Verdict, round_id: str = ""):
    with _lock:
        _, target, _, _ = _scope(round_id)
        if round_id and v.id not in {x["id"] for x in _items(round_id)}:
            raise HTTPException(400, "这条样本不属于当前抽查轮次")
        d = _load(round_id)
        if v.verdict == "clear":
            d.pop(v.id, None)
        elif v.verdict in ("keep", "drop"):
            d[v.id] = v.verdict
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_suffix(".tmp")
        tmp.write_text(json.dumps(d, ensure_ascii=False, indent=0), encoding="utf-8")
        tmp.replace(target)
    return {"ok": True, "n": len(d)}


@router.get("/review", response_class=HTMLResponse)
def page():
    return (HERE / "static" / "review.html").read_text(encoding="utf-8")
