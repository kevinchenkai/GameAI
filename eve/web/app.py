"""eve-web：手机优先的聊天页 + 后端（方案 V1.2 §6）。

- 0.0.0.0:8188 对外；模型走本机 vLLM（OpenAI 兼容接口，127.0.0.1:8000）
- SQLite 存聊天记录和 👍/👎
- 可选口令：环境变量 EVE_PASSCODE 非空才启用（默认不启用）

运行：EVE_MODEL=qwen35-4b uvicorn app:app --host 0.0.0.0 --port 8188
"""
from __future__ import annotations

import datetime as dt
import hashlib
import os
import re
import sqlite3
import time
from contextlib import closing
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from pydantic import BaseModel

import prompt as P
from review import router as review_router
from compare import router as compare_router
from reply_runtime import generate_reply, to_bubbles, dependency_health
import compare as comparison
import json
import logging

logger = logging.getLogger(__name__)

HERE = Path(__file__).resolve().parent
VLLM_URL = os.environ.get("EVE_VLLM_URL", "http://127.0.0.1:8000/v1/chat/completions")
MODEL = os.environ.get("EVE_MODEL", "qwen35-4b")
DB_PATH = os.environ.get("EVE_DB", str(HERE.parent / "data" / "eve.sqlite"))
PERSONA_PATH = os.environ.get("EVE_PERSONA", str(P.DEFAULT_PERSONA))
PASSCODE = os.environ.get("EVE_PASSCODE", "")
HISTORY_TURNS = int(os.environ.get("EVE_HISTORY_TURNS", "20"))

app = FastAPI(title="eve-web", docs_url=None, redoc_url=None)
app.include_router(review_router)  # /review 人工抽查页（M2 环节⑧）
app.include_router(compare_router)


# ── 存储 ─────────────────────────────────────────
def db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    with closing(db()) as c, c:
        c.executescript(
            """
            CREATE TABLE IF NOT EXISTS messages (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              role TEXT NOT NULL CHECK (role IN ('user','eve')),
              content TEXT NOT NULL,
              model TEXT,
              source TEXT,             -- model / fallback
              latency_ms INTEGER,
              feedback INTEGER,        -- 1 / -1 / NULL
              created_at TEXT NOT NULL
            );
            """
        )
        columns = {row[1] for row in c.execute("PRAGMA table_info(messages)")}
        if "rule_id" not in columns:
            c.execute("ALTER TABLE messages ADD COLUMN rule_id TEXT NOT NULL DEFAULT ''")


init_db()


def now_cn() -> dt.datetime:
    return dt.datetime.now(P.TZ)


# ── 可选口令 ─────────────────────────────────────
def _token() -> str:
    return hashlib.sha256(("eve:" + PASSCODE).encode()).hexdigest()


@app.middleware("http")
async def passcode_guard(request: Request, call_next):
    if PASSCODE and request.url.path.startswith("/api/") and request.url.path != "/api/login":
        if request.cookies.get("eve_auth") != _token():
            return JSONResponse({"error": "need_login"}, status_code=401)
    return await call_next(request)


class Login(BaseModel):
    passcode: str


@app.post("/api/login")
def login(body: Login):
    if not PASSCODE:
        return {"ok": True}
    if body.passcode != PASSCODE:
        time.sleep(1.0)
        raise HTTPException(401, "wrong")
    resp = JSONResponse({"ok": True})
    resp.set_cookie("eve_auth", _token(), max_age=3600 * 24 * 365, httponly=True, samesite="lax")
    return resp



# ── 接口 ─────────────────────────────────────────
class ChatIn(BaseModel):
    message: str


def recent_history(limit_turns: int) -> list[dict]:
    """Only complete exchanges, excluding legacy failed or orphaned turns."""
    if limit_turns <= 0:
        return []
    pairs = []
    pending = None
    with closing(db()) as c:
        rows = c.execute(
            "SELECT role, content, source FROM messages ORDER BY id DESC"
        )
        for row in rows:
            if row['role'] == 'eve':
                pending = row if row['source'] != 'fallback' else None
            elif pending is not None:
                pairs.append([{'role': 'user', 'content': row['content']},
                              {'role': 'assistant', 'content': pending['content']}])
                pending = None
                if len(pairs) >= limit_turns:
                    break
    return [turn for pair in reversed(pairs) for turn in pair]


def save(role: str, content: str, **kw) -> int:
    with closing(db()) as c, c:
        cur = c.execute(
            "INSERT INTO messages(role, content, model, source, latency_ms, created_at, rule_id) VALUES (?,?,?,?,?,?,?)",
            (role, content, kw.get("model"), kw.get("source"), kw.get("latency_ms"), now_cn().isoformat(), kw.get("rule_id", "")),
        )
        return cur.lastrowid


def save_exchange(message: str, reply: str, **kw) -> int:
    """Commit both sides together only after successful generation."""
    stamp = now_cn().isoformat()
    with closing(db()) as c, c:
        c.execute("INSERT INTO messages(role,content,created_at) VALUES ('user',?,?)", (message, stamp))
        cur = c.execute(
            "INSERT INTO messages(role,content,model,source,latency_ms,created_at,rule_id) VALUES ('eve',?,?,?,?,?,?)",
            (reply, kw.get('model'), kw.get('source'), kw.get('latency_ms'), stamp, kw.get('rule_id', '')))
        return cur.lastrowid


@app.post("/api/chat")
async def chat(body: ChatIn):
    msg = body.message.strip()[:500]
    if not msg:
        raise HTTPException(400, "empty")
    persona = P.load_persona(PERSONA_PATH)  # 每次读，改人设不用重启
    now = now_cn()
    past = recent_history(HISTORY_TURNS)
    t0 = time.time()
    rule_id = ""
    try:
        result = await generate_reply(persona, {"url": VLLM_URL, "model": MODEL}, msg, past, now)
        bubbles, source, rule_id = result.text.split("\n"), result.source, result.rule_id
    except Exception:
        logger.exception("Main reply failed model=%s policy=%s", MODEL, persona.get("verification_policy_version", 2))
        raise HTTPException(503, detail="聊天服务暂时不可用，请稍后重试；这条消息未保存。")
    ms = int((time.time() - t0) * 1000)
    reply = "\n".join(bubbles)
    mid = save_exchange(msg, reply, model=MODEL, source=source, latency_ms=ms, rule_id=rule_id)
    return {"id": mid, "bubbles": bubbles, "source": source, "latency_ms": ms, "rule_id": rule_id}


@app.get("/api/history")
def history(limit: int = 60):
    with closing(db()) as c:
        rows = c.execute(
            "SELECT id, role, content, feedback, created_at FROM messages ORDER BY id DESC LIMIT ?",
            (min(limit, 500),),
        ).fetchall()
    return [dict(r) for r in reversed(rows)]


class FeedbackIn(BaseModel):
    id: int
    score: int  # 1 / -1 / 0（取消）


@app.post("/api/feedback")
def feedback(body: FeedbackIn):
    val = None if body.score == 0 else (1 if body.score > 0 else -1)
    with closing(db()) as c, c:
        c.execute("UPDATE messages SET feedback=? WHERE id=? AND role='eve'", (val, body.id))
    return {"ok": True}


STATUS = {"work": "上班摸鱼中", "after_work": "下班路上", "home": "在家", "late": "睡着了吧",
          "morning": "通勤中", "weekend": "周末"}


@app.get("/api/status")
def status():
    return {"status": STATUS[P.scene_key(now_cn())], "need_login": bool(PASSCODE), "model": MODEL}


@app.get("/healthz")
async def healthz():
    try:
        configured = [(P.load_persona(PERSONA_PATH), {"url":VLLM_URL,"model":MODEL})]
        if comparison.CONFIG.exists():
            for cfg in json.loads(comparison.CONFIG.read_text()).get("candidates", []):
                configured.append((P.load_persona(cfg.get("persona_path") or P.DEFAULT_PERSONA), cfg))
        result = await dependency_health(configured)
        return JSONResponse(result, status_code=200 if result["ok"] else 503)
    except Exception:
        logger.exception("Dependency health check failed")
        return JSONResponse({"ok":False,"error":"dependency_check_failed"}, status_code=503)


@app.get("/", response_class=HTMLResponse)
def index():
    return (HERE / "static" / "index.html").read_text(encoding="utf-8")


@app.get("/favicon.ico")
def favicon():
    return FileResponse(HERE / "static" / "avatar.jpg")


@app.get("/static/{name}")
def static(name: str):
    f = (HERE / "static" / name).resolve()
    if f.parent != (HERE / "static").resolve() or not f.is_file():
        raise HTTPException(404)
    return FileResponse(f)
