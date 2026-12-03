from __future__ import annotations

from contextlib import asynccontextmanager
import xunji_agent
from fastapi.openapi.utils import get_openapi

import base64
import binascii
import json
import os
import secrets
import time
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from ai_service import scan_nutrition_label, analyze_voice_memo, generate_daily_brief, get_gemini_key, get_quota_status
from garmin_service import (
    BASE_DIR,
    ENV_PATH,
    create_garmin_client,
    clear_activity_caches,
    fetch_daily_health,
    fetch_running_hub,
    fetch_strength_hub,
    fetch_activity_calendar,
    fetch_run_route,
    fetch_workout_detail,
    log_hydration_to_garmin,
    log_weight_to_garmin,
)

CN_TZ = timezone(timedelta(hours=8))
DATA_DIR = BASE_DIR / "data"
GARMIN_CACHE_DIR = DATA_DIR / "garmin_cache"
BRIEF_CACHE_DIR = DATA_DIR / "brief_cache"
VOICE_DIR = DATA_DIR / "voice_notes"

for d in (GARMIN_CACHE_DIR, BRIEF_CACHE_DIR, VOICE_DIR):
    d.mkdir(parents=True, exist_ok=True)

@asynccontextmanager
async def lifespan(app: FastAPI):
    async with xunji_agent.mcp.session_manager.run():
        yield


app = FastAPI(title="MyDaily Personal Backend", version="1.30.0", lifespan=lifespan)
app.include_router(xunji_agent.owner)
app.include_router(xunji_agent.reads)
app.mount("/mcp", xunji_agent.mcp.streamable_http_app())
app.middleware("http")(xunji_agent.authorize)


@app.get("/agent/openapi.json", include_in_schema=False)
def agent_schema(request: Request):
    schema = get_openapi(title="MyDaily 训记只读接口", version="1.30.0", routes=xunji_agent.reads.routes)
    schema["servers"] = [{"url": str(request.base_url).rstrip("/")}]
    schema.setdefault("components", {})["securitySchemes"] = {"AgentToken": {"type":"http","scheme":"bearer"}}
    schema["security"] = [{"AgentToken":[]}]
    return schema

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _get_api_secret() -> str:
    load_dotenv(ENV_PATH, override=True)
    return (os.getenv("API_SECRET_TOKEN") or "").strip()


@app.middleware("http")
async def verify_api_token_middleware(request: Request, call_next):
    # Allow CORS preflight & public keep-alive /api/ping (used by cron-job.org)
    if request.method == "OPTIONS" or request.url.path in ("/", "/api/ping"):
        return await call_next(request)

    expected = _get_api_secret()
    if expected and request.url.path.startswith("/api/"):
        provided = (
            request.headers.get("X-API-Token")
            or request.query_params.get("token")
            or ""
        ).strip()
        if not secrets.compare_digest(provided, expected):
            return JSONResponse(
                status_code=401,
                content={"detail": "访问口令无效或未填写，请在手机设置中填入 API_SECRET_TOKEN"},
            )
    return await call_next(request)

_garmin_client = None


def _get_client(force_reconnect: bool = False):
    global _garmin_client
    if _garmin_client is None or force_reconnect:
        _garmin_client = create_garmin_client()
    return _garmin_client


class CalendarEventItem(BaseModel):
    id: str = ""
    title: str
    start: str = ""
    end: str = ""
    all_day: bool = False
    location: str | None = None
    calendar_title: str | None = None


class ReminderItem(BaseModel):
    id: str = ""
    title: str
    due_date: str | None = None
    completed: bool = False
    priority: int = 0
    notes: str | None = None
    list_title: str | None = None


class DailyBriefRequest(BaseModel):
    date: str
    health: dict[str, Any] | None = None
    events: list[CalendarEventItem] = Field(default_factory=list)
    reminders: list[ReminderItem] = Field(default_factory=list)
    force: bool = False


class WeightLogRequest(BaseModel):
    weight_kg: float


class HydrationLogRequest(BaseModel):
    amount_ml: float
    date: str | None = None


@app.get("/api/ping")
def ping(request: Request) -> dict[str, Any]:
    expected = _get_api_secret()
    provided = (request.headers.get("X-API-Token") or "").strip()
    token_ok = True if not expected else secrets.compare_digest(provided, expected)
    return {
        "ok": True,
        "service": "MyDaily Backend",
        "version": "1.30.0",
        "auth_required": bool(expected),
        "token_valid": token_ok,
        "server_time": datetime.now(CN_TZ).strftime("%Y-%m-%d %H:%M:%S"),
        "gemini_configured": bool(get_gemini_key()),
        "ai_quota": get_quota_status(),
    }


@app.post("/api/garmin/cache/reset")
def reset_garmin_activity_cache():
    return {"ok": True, "removed": clear_activity_caches()}


@app.get("/api/garmin/calendar")
def get_activity_calendar(month: str = Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$"), refresh: bool = False):
    try:
        return fetch_activity_calendar(_get_client(force_reconnect=False), month, refresh)
    except Exception as exc:
        raise HTTPException(502, "获取运动日历失败，请稍后重试") from exc


@app.get("/api/garmin/strength-hub")
def get_garmin_strength_hub(refresh: bool = False):
    try:
        return fetch_strength_hub(_get_client(force_reconnect=False), force_refresh=refresh)
    except Exception:
        try:
            return fetch_strength_hub(_get_client(force_reconnect=True), force_refresh=refresh)
        except Exception as exc:
            raise HTTPException(502, "获取佳明力量训练失败") from exc


@app.get("/api/garmin/cycling-hub")
def get_garmin_cycling_hub(refresh: bool = False):
    try:
        return fetch_running_hub(_get_client(force_reconnect=False), force_refresh=refresh, sport="cycling")
    except Exception:
        try:
            return fetch_running_hub(_get_client(force_reconnect=True), force_refresh=refresh, sport="cycling")
        except Exception as exc:
            raise HTTPException(502, "获取佳明骑行汇总失败") from exc


@app.get("/api/garmin/running-hub")
def get_garmin_running_hub(
    refresh: bool = Query(default=False, description="Force incremental sync from Garmin"),
) -> dict[str, Any]:
    try:
        client = _get_client(force_reconnect=False)
        return fetch_running_hub(client, force_refresh=refresh)
    except Exception:
        try:
            client = _get_client(force_reconnect=True)
            return fetch_running_hub(client, force_refresh=refresh)
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"获取佳明跑步汇总失败: {exc}") from exc


@app.get("/api/garmin/run-route/{activity_id}")
def get_run_route(activity_id: int):
    try:
        return fetch_run_route(_get_client(force_reconnect=False), activity_id)
    except Exception as exc:
        raise HTTPException(status_code=502, detail="获取轨迹失败") from exc


@app.get("/api/garmin/activity/{activity_id}")
def get_garmin_activity_detail(activity_id: str) -> dict[str, Any]:
    try:
        client = _get_client(force_reconnect=False)
        return fetch_workout_detail(client, activity_id)
    except Exception:
        try:
            client = _get_client(force_reconnect=True)
            return fetch_workout_detail(client, activity_id)
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"获取运动详情失败: {exc}") from exc


@app.post("/api/garmin/hydration")
def record_garmin_hydration(req: HydrationLogRequest) -> dict[str, Any]:
    if req.amount_ml <= 0 or req.amount_ml > 5000:
        raise HTTPException(status_code=400, detail="请输入合理的饮水量 (ml)")
    target_date = req.date or datetime.now(CN_TZ).date().isoformat()
    try:
        client = _get_client(force_reconnect=False)
        res = log_hydration_to_garmin(client, req.amount_ml, target_date=target_date)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"写入佳明饮水数据失败: {exc}") from exc

    cache_file = GARMIN_CACHE_DIR / f"{target_date}.json"
    cache_file.unlink(missing_ok=True)
    return res


@app.post("/api/garmin/weight")
def record_garmin_weight(req: WeightLogRequest) -> dict[str, Any]:
    if req.weight_kg <= 20 or req.weight_kg >= 300:
        raise HTTPException(status_code=400, detail="请输入合理的体重数值 (kg)")
    try:
        client = _get_client(force_reconnect=False)
        res = log_weight_to_garmin(client, req.weight_kg)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"写入佳明体重失败: {exc}") from exc

    # Clear today's Garmin cache so next refresh reflects updated weight immediately
    today_str = datetime.now(CN_TZ).date().isoformat()
    cache_file = GARMIN_CACHE_DIR / f"{today_str}.json"
    cache_file.unlink(missing_ok=True)
    return res


@app.get("/api/garmin/daily")
def get_garmin_daily(
    date: str | None = Query(default=None, description="YYYY-MM-DD"),
    refresh: bool = Query(default=False, description="Force bypass local cache"),
    ttl_seconds: int = Query(default=600, description="Cache TTL in seconds"),
) -> dict[str, Any]:
    target_date = date or datetime.now(CN_TZ).date().isoformat()
    cache_file = GARMIN_CACHE_DIR / f"{target_date}.json"

    if not refresh and cache_file.exists():
        age = time.time() - cache_file.stat().st_mtime
        if age < ttl_seconds:
            try:
                cached = json.loads(cache_file.read_text(encoding="utf-8"))
                cached["from_cache"] = True
                return cached
            except Exception:
                pass

    try:
        client = _get_client(force_reconnect=False)
        data = fetch_daily_health(client, target_date=target_date)
    except Exception:
        try:
            client = _get_client(force_reconnect=True)
            data = fetch_daily_health(client, target_date=target_date)
        except Exception as exc:
            # Return stale cache if available so offline/rate-limit never blanks the UI
            if cache_file.exists():
                cached = json.loads(cache_file.read_text(encoding="utf-8"))
                cached["from_cache"] = True
                cached["sync_warning"] = str(exc)
                return cached
            raise HTTPException(status_code=502, detail=f"拉取佳明数据失败: {exc}") from exc

    data["from_cache"] = False
    cache_file.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return data


@app.post("/api/ai/daily-brief")
def create_daily_brief(req: DailyBriefRequest) -> dict[str, Any]:
    return generate_daily_brief(
        date_str=req.date,
        health=req.health,
        events=[e.model_dump() for e in req.events],
        reminders=[r.model_dump() for r in req.reminders],
        cache_dir=BRIEF_CACHE_DIR,
        force=req.force,
    )


def _voice_index_file(date_str: str) -> Path:
    return VOICE_DIR / f"notes_{date_str}.json"


def _load_voice_notes(date_str: str) -> list[dict[str, Any]]:
    idx = _voice_index_file(date_str)
    if not idx.exists():
        return []
    try:
        return json.loads(idx.read_text(encoding="utf-8"))
    except Exception:
        return []


def _save_voice_notes(date_str: str, notes: list[dict[str, Any]]) -> None:
    _voice_index_file(date_str).write_text(
        json.dumps(notes, ensure_ascii=False, indent=2), encoding="utf-8"
    )


class NutritionPhoto(BaseModel):
    image: str = Field(min_length=1, max_length=8_000_000)


@app.post("/api/nutrition/scan")
def scan_food_label(photo: NutritionPhoto) -> dict[str, str]:
    try:
        image = base64.b64decode(photo.image, validate=True)
    except binascii.Error as exc:
        raise HTTPException(400, "图片格式无效") from exc
    if image.startswith(bytes.fromhex("ffd8ff")):
        mime = "image/jpeg"
    elif image.startswith(bytes.fromhex("89504e470d0a1a0a")):
        mime = "image/png"
    else:
        raise HTTPException(415, "请选择 JPEG 或 PNG 照片")
    try:
        return scan_nutrition_label(image, mime)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(502, "营养表识别服务暂不可用，请重试或手动填写") from exc


@app.get("/api/voice-notes")
def list_voice_notes(date: str | None = Query(default=None)) -> dict[str, Any]:
    target_date = date or datetime.now(CN_TZ).date().isoformat()
    return {"date": target_date, "notes": _load_voice_notes(target_date)}


@app.post("/api/voice-notes")
async def upload_voice_note(
    audio: UploadFile = File(...),
    duration_seconds: float = Form(default=0.0),
    date: str | None = Form(default=None),
) -> dict[str, Any]:
    now = datetime.now(CN_TZ)
    target_date = date or now.date().isoformat()
    note_id = uuid.uuid4().hex[:10]

    ext = Path(audio.filename or "memo.m4a").suffix or ".m4a"
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="空白音频文件")

    saved_audio_path = VOICE_DIR / f"{target_date}_{note_id}{ext}"
    saved_audio_path.write_bytes(audio_bytes)

    mime_map = {
        ".m4a": "audio/mp4",
        ".mp4": "audio/mp4",
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".aac": "audio/aac",
        ".caf": "audio/x-caf",
    }
    mime_type = audio.content_type or mime_map.get(ext.lower(), "audio/mp4")

    try:
        ai_res = analyze_voice_memo(audio_bytes, mime_type=mime_type)
    except Exception as exc:
        ai_res = {
            "analyzed": False,
            "title": "语音速记（AI 解析异常）",
            "transcript": f"音频已保存，AI 解析出错：{exc}",
            "action_items": [],
        }

    note_record = {
        "id": note_id,
        "date": target_date,
        "created_time": now.strftime("%H:%M"),
        "duration_seconds": round(duration_seconds, 1),
        "analyzed": ai_res.get("analyzed", False),
        "title": ai_res.get("title", "语音速记"),
        "transcript": ai_res.get("transcript", ""),
        "action_items": ai_res.get("action_items", []),
        "audio_file": saved_audio_path.name,
    }

    notes = _load_voice_notes(target_date)
    notes.insert(0, note_record)
    _save_voice_notes(target_date, notes)
    return note_record


@app.post("/api/voice-notes/{note_id}/reanalyze")
def reanalyze_voice_note(note_id: str, date: str | None = Query(default=None)) -> dict[str, Any]:
    target_date = date or datetime.now(CN_TZ).date().isoformat()
    notes = _load_voice_notes(target_date)
    for note in notes:
        if note.get("id") == note_id:
            audio_path = VOICE_DIR / note.get("audio_file", "")
            if not audio_path.exists():
                raise HTTPException(status_code=404, detail="找不到原始音频文件")
            ai_res = analyze_voice_memo(audio_path.read_bytes(), mime_type="audio/mp4")
            note.update(
                {
                    "analyzed": ai_res.get("analyzed", False),
                    "title": ai_res.get("title", note["title"]),
                    "transcript": ai_res.get("transcript", note["transcript"]),
                    "action_items": ai_res.get("action_items", []),
                }
            )
            _save_voice_notes(target_date, notes)
            return note
    raise HTTPException(status_code=404, detail="找不到该条语音速记")


@app.delete("/api/voice-notes/{note_id}")
def delete_voice_note(note_id: str, date: str | None = Query(default=None)) -> dict[str, Any]:
    target_date = date or datetime.now(CN_TZ).date().isoformat()
    notes = _load_voice_notes(target_date)
    remaining = []
    for note in notes:
        if note.get("id") == note_id:
            audio_path = VOICE_DIR / note.get("audio_file", "")
            if audio_path.exists():
                audio_path.unlink(missing_ok=True)
        else:
            remaining.append(note)
    _save_voice_notes(target_date, remaining)
    return {"ok": True}


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("server:app", host="0.0.0.0", port=port, reload=False)
