"""两个候选版本的手机盲测；会话、历史和偏好只保存在服务器本地。"""
from __future__ import annotations

import datetime as dt
import json
import os
import secrets
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

import prompt as P
from reply_safety import urgent_reply
from reply_quality import verify_draft
import reply_quality_followup as followup
import reply_guard_s1 as s1guard
import reply_guard_sg1 as sg1guard
import reply_guard_sg11 as sg11guard
import reply_guard_sg12 as sg12guard
import reply_guard_sg13 as sg13guard
import reply_guard_demand as demandguard
import reply_guard_demand2 as demand2guard
import reply_guard_demand3 as demand3guard
import reply_guard_demand4 as demand4guard

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "data"
CONFIG = Path(os.environ.get("EVE_COMPARE_CONFIG", DATA / "bline_20261113/blind_models.json"))
DB = Path(os.environ.get("EVE_COMPARE_DB", DATA / "blind_compare.sqlite"))
router = APIRouter()


def connect():
    DB.parent.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(DB)
    c.row_factory = sqlite3.Row
    c.executescript("""
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, mapping TEXT NOT NULL, created_at TEXT NOT NULL,
      choice TEXT, note TEXT);
    CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, session TEXT NOT NULL, variant TEXT NOT NULL,
      role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS session_meta(session TEXT PRIMARY KEY, trial_id TEXT NOT NULL, note TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reply_audit(message_id INTEGER PRIMARY KEY, source TEXT NOT NULL, rule_id TEXT NOT NULL);
    """)
    return c


def session(sid):
    with closing(connect()) as c:
        r = c.execute("SELECT * FROM sessions WHERE id=?", (sid,)).fetchone()
    if r is None:
        raise HTTPException(404, "会话不存在，请新建一轮")
    return dict(r)


def history(sid, variant):
    with closing(connect()) as c:
        rows = c.execute("SELECT role,content FROM messages WHERE session=? AND variant=? ORDER BY id", (sid, variant)).fetchall()
    return [dict(r) for r in rows]


@router.get("/compare", response_class=HTMLResponse)
def page():
    return (HERE / "static/compare.html").read_text()


@router.get("/api/compare/status")
def status():
    if not CONFIG.exists():
        return {"ready": False}
    return {"ready": True, "note": json.loads(CONFIG.read_text()).get("note", "")}


@router.post("/api/compare/session")
def create_session():
    if not CONFIG.exists():
        raise HTTPException(503, "候选版本还在准备中")
    config = json.loads(CONFIG.read_text())
    models = config["candidates"]
    if len(models) != 2:
        raise HTTPException(503, "候选版本还在准备中")
    if secrets.randbelow(2):
        models = list(reversed(models))
    mapping = dict(zip(("A", "B"), models))
    sid = secrets.token_urlsafe(24)
    with closing(connect()) as c, c:
        c.execute("INSERT INTO sessions(id,mapping,created_at) VALUES(?,?,?)", (sid, json.dumps(mapping), dt.datetime.now(P.TZ).isoformat()))
        c.execute("INSERT INTO session_meta(session,trial_id,note) VALUES(?,?,?)",
                  (sid, config.get("trial_id", "first-round"), config.get("note", "实验候选，仍有未达标项")))
    return {"session_id": sid}


@router.get("/api/compare/history")
def get_history(session_id: str, variant: Literal["A", "B"]):
    s = session(session_id)
    with closing(connect()) as c:
        meta = c.execute("SELECT trial_id,note FROM session_meta WHERE session=?", (session_id,)).fetchone()
    return {"messages": history(session_id, variant), "choice": s["choice"], "note": s["note"],
            "trial_id": meta["trial_id"] if meta else "first-round",
            "trial_note": meta["note"] if meta else "这是之前的一轮对比；点击「新一轮」可体验当前候选，旧记录会保留。"}


class Chat(BaseModel):
    session_id: str
    variant: Literal["A", "B"]
    message: str = Field(min_length=1, max_length=500)


@router.post("/api/compare/chat")
async def chat(body: Chat):
    s = session(body.session_id)
    model = json.loads(s["mapping"])[body.variant]
    msg = body.message.strip()
    if not msg:
        raise HTTPException(400, "消息不能为空")
    now = dt.datetime.now(P.TZ)
    persona = P.load_persona(model.get("persona_path") or P.DEFAULT_PERSONA)
    past = history(body.session_id, body.variant)[-40:]
    use_s1_context = persona.get("verification_policy_version", 2) >= 5
    policy = demand4guard if persona.get("verification_policy_version", 2) >= 15 else demand3guard if persona.get("verification_policy_version", 2) >= 14 else demand2guard if persona.get("verification_policy_version", 2) >= 13 else demandguard if persona.get("verification_policy_version", 2) >= 12 else sg13guard if persona.get("verification_policy_version", 2) >= 11 else sg12guard if persona.get("verification_policy_version", 2) >= 10 else sg11guard if persona.get("verification_policy_version", 2) >= 9 else sg1guard if persona.get("verification_policy_version", 2) >= 8 else s1guard
    shared_urgent = persona.get("urgent_policy_version", 0) >= 8
    system = policy.build_system_prompt(persona, now, msg, past) if use_s1_context else P.build_system_prompt(persona, now, current_message=msg)
    messages = [{"role": "system", "content": system}]
    messages += past
    messages.append({"role": "user", "content": msg})
    use_followup = persona.get("verification_policy_version", 2) >= 3
    text = sg1guard.urgent_reply(msg, past) if shared_urgent else policy.urgent_reply(msg, past) if use_s1_context else followup.urgent_reply(msg) if use_followup else urgent_reply(msg)
    source = "safety_guard" if text else "model"
    rule_id = ("s1_context_imminent_risk_sg1" if shared_urgent or persona.get("verification_policy_version", 0)>=8 else "s1_context_imminent_risk_v5" if use_s1_context else "imminent_risk_or_severe_pain") if text else ""
    try:
        if not text:
            async with httpx.AsyncClient(timeout=60) as cli:
                r = await cli.post(model["url"], json={"model": model["model"], "messages": messages,
                    "temperature": .8, "top_p": .9, "max_tokens": 300,
                    "chat_template_kwargs": {"enable_thinking": False}})
                r.raise_for_status()
                text = (r.json()["choices"][0]["message"]["content"] or "").strip()
                if not text:
                    raise ValueError("empty answer")
                async def regenerate(editor):
                    rr = await cli.post(model["url"], json={"model": model["model"], "messages": editor,
                        "temperature": .2, "max_tokens": 300, "chat_template_kwargs": {"enable_thinking": False}})
                    rr.raise_for_status()
                    return rr.json()["choices"][0]["message"]["content"] or ""
                if use_s1_context:
                    text, source, rule_id = await policy.verify_draft(persona, msg, now, text, regenerate, past)
                elif shared_urgent and not persona.get("verified_replies"):
                    text, source, rule_id = text, "model", ""
                else:
                    text, source, rule_id = await (followup.verify_draft if use_followup else verify_draft)(persona, msg, now, text, regenerate)
    except Exception:
        raise HTTPException(503, "这一轮连接失败，请稍后重试") from None
    with closing(connect()) as c, c:
        for role, content in (("user", msg), ("assistant", text)):
            cur = c.execute("INSERT INTO messages(session,variant,role,content,created_at) VALUES(?,?,?,?,?)",
                      (body.session_id, body.variant, role, content, now.isoformat()))
            if role == "assistant":
                c.execute("INSERT INTO reply_audit(message_id,source,rule_id) VALUES(?,?,?)", (cur.lastrowid,source,rule_id))
    return {"reply": text, "source": source}


class Vote(BaseModel):
    session_id: str
    choice: Literal["A", "B", "tie"]
    note: str = Field(default="", max_length=2000)


@router.post("/api/compare/vote")
def vote(body: Vote):
    session(body.session_id)
    with closing(connect()) as c, c:
        c.execute("UPDATE sessions SET choice=?,note=? WHERE id=?", (body.choice, body.note, body.session_id))
    return {"ok": True}
