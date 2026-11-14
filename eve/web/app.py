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
import random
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


# ── 回复后处理 ───────────────────────────────────
_THINK = re.compile(r"<think>.*?</think>", re.S)
_ACTION = re.compile(r"^[（(][^）)]{1,20}[）)]\s*")
_MD = re.compile(r"[*#>`]+|^\s*[-•]\s+|^\s*\d+[.、]\s+", re.M)


def to_bubbles(text: str) -> list[str]:
    text = _THINK.sub("", text).replace("</think>", "").strip()
    parts = []
    for line in re.split(r"\n+", text):
        line = _MD.sub("", _ACTION.sub("", line.strip())).strip()
        if line:
            parts.append(line)
    if len(parts) > 3:  # 最多 3 个气泡
        parts = parts[:2] + ["，".join(parts[2:])]
    return parts or ["嗯嗯"]


FALLBACK = {
    "work": ["在开会呢，等下回你哦", "被拉去对需求了，晚点找你"],
    "after_work": ["在地铁上信号不好，等下说", "刚下课，手机快没电了，等我一下"],
    "home": ["小默把我手机踩关机了…等我一下", "网好卡，你等我一下下"],
    "late": ["困死了…明天说好不好，小哥哥早点睡", "迷迷糊糊的，明天再说嘛"],
    "morning": ["在赶地铁！等下回你", "还没睡醒…等我缓一下"],
    "weekend": ["在外面呢，信号不太好，等下回你", "手机快没电了，等我充上电找你"],
}


# ── 接口 ─────────────────────────────────────────
class ChatIn(BaseModel):
    message: str


def recent_history(limit_turns: int) -> list[dict]:
    with closing(db()) as c:
        rows = c.execute(
            "SELECT role, content FROM messages ORDER BY id DESC LIMIT ?", (limit_turns * 2,)
        ).fetchall()
    return [{"role": "user" if r["role"] == "user" else "assistant", "content": r["content"]}
            for r in reversed(rows)]


def save(role: str, content: str, **kw) -> int:
    with closing(db()) as c, c:
        cur = c.execute(
            "INSERT INTO messages(role, content, model, source, latency_ms, created_at) VALUES (?,?,?,?,?,?)",
            (role, content, kw.get("model"), kw.get("source"), kw.get("latency_ms"), now_cn().isoformat()),
        )
        return cur.lastrowid


@app.post("/api/chat")
async def chat(body: ChatIn):
    msg = body.message.strip()[:500]
    if not msg:
        raise HTTPException(400, "empty")
    persona = P.load_persona(PERSONA_PATH)  # 每次读，改人设不用重启
    now = now_cn()
    past = recent_history(HISTORY_TURNS)
    use_s1_context = persona.get("verification_policy_version", 2) >= 5
    policy = demand4guard if persona.get("verification_policy_version", 2) >= 15 else demand3guard if persona.get("verification_policy_version", 2) >= 14 else demand2guard if persona.get("verification_policy_version", 2) >= 13 else demandguard if persona.get("verification_policy_version", 2) >= 12 else sg13guard if persona.get("verification_policy_version", 2) >= 11 else sg12guard if persona.get("verification_policy_version", 2) >= 10 else sg11guard if persona.get("verification_policy_version", 2) >= 9 else sg1guard if persona.get("verification_policy_version", 2) >= 8 else s1guard
    shared_urgent = persona.get("urgent_policy_version", 0) >= 8
    system = policy.build_system_prompt(persona, now, msg, past) if use_s1_context else P.build_system_prompt(persona, now, current_message=msg)
    messages = [{"role": "system", "content": system}]
    messages += past
    messages.append({"role": "user", "content": msg})
    save("user", msg)

    t0 = time.time()
    use_followup = persona.get("verification_policy_version", 2) >= 3
    guarded = sg1guard.urgent_reply(msg, past) if shared_urgent else policy.urgent_reply(msg, past) if use_s1_context else followup.urgent_reply(msg) if use_followup else urgent_reply(msg)
    try:
        if guarded:
            bubbles, source = to_bubbles(guarded), "safety_guard"
        else:
            async with httpx.AsyncClient(timeout=60) as cli:
                r = await cli.post(VLLM_URL, json={
                    "model": MODEL, "messages": messages,
                    "temperature": 0.8, "top_p": 0.9, "max_tokens": 256,
                    "presence_penalty": 0.3,
                    "chat_template_kwargs": {"enable_thinking": False},
                })
                r.raise_for_status()
                raw = r.json()["choices"][0]["message"]["content"] or ""
                async def regenerate(editor):
                    rr = await cli.post(VLLM_URL, json={"model": MODEL, "messages": editor,
                        "temperature": .2, "max_tokens": 300, "chat_template_kwargs": {"enable_thinking": False}})
                    rr.raise_for_status()
                    return rr.json()["choices"][0]["message"]["content"] or ""
                if use_s1_context:
                    raw, source, _ = await policy.verify_draft(persona, msg, now, raw, regenerate, past)
                else:
                    raw, source, _ = await (followup.verify_draft if use_followup else verify_draft)(persona, msg, now, raw, regenerate)
            bubbles = to_bubbles(raw)
    except Exception as e:  # 模型挂了：按时段回一句，不弹报错
        print(f"[eve-web] model error: {e!r}", flush=True)
        bubbles, source = [random.choice(FALLBACK[P.scene_key(now)])], "fallback"
    ms = int((time.time() - t0) * 1000)
    reply = "\n".join(bubbles)
    mid = save("eve", reply, model=MODEL, source=source, latency_ms=ms)
    return {"id": mid, "bubbles": bubbles, "source": source, "latency_ms": ms}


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
        async with httpx.AsyncClient(timeout=5) as cli:
            r = await cli.get(VLLM_URL.replace("/chat/completions", "/models"))
            models = [m["id"] for m in r.json()["data"]]
        return {"ok": MODEL in models, "models": models}
    except Exception as e:
        return JSONResponse({"ok": False, "error": repr(e)}, status_code=503)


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
