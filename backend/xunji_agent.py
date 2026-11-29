"""Read-only Xunji adapter shared by HTTP and streamable HTTP MCP clients."""
import base64
import hashlib
import hmac
import json
import os
import threading
import time
from contextvars import ContextVar
from datetime import date, timedelta
from typing import Literal
from pathlib import Path
from tempfile import NamedTemporaryFile

import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from pydantic import BaseModel, Field, SecretStr

mcp = FastMCP("MyDaily 训记", stateless_http=True, json_response=True,
              streamable_http_path="/", host="0.0.0.0",
              transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=True,
                  allowed_hosts=["mydaily-backend.onrender.com", "localhost:*", "127.0.0.1:*"],
                  allowed_origins=["https://mydaily-backend.onrender.com", "http://localhost:*", "http://127.0.0.1:*"]))
owner = APIRouter(prefix="/api/xunji")
reads = APIRouter(prefix="/agent/v1")
credentials = ContextVar("xunji_credentials")
token_file = Path(__file__).parent / "data" / "agent.token"
cache = {}
lock = threading.Lock()


class Keys(BaseModel):
    diet: SecretStr = Field(min_length=1, max_length=1024)
    search: SecretStr = Field(min_length=1, max_length=1024)
    training: SecretStr = Field(min_length=1, max_length=1024)
    body: SecretStr = Field(min_length=1, max_length=1024)
    templates: SecretStr = Field(min_length=1, max_length=1024)


def cipher():
    # Both factors are already persistent deployment secrets. Rotating either revokes prior tokens.
    secret = os.getenv("API_SECRET_TOKEN", "")
    server_key = os.getenv("XUNJI_SEAL_SECRET") or os.getenv("GEMINI_API_KEY")
    if not secret or not server_key:
        raise HTTPException(503, "服务端尚未配置只读令牌密钥")
    derived = hmac.digest(server_key.encode(), b"MyDaily/Xunji/read/v1\0" + secret.encode(), "sha256")
    return Fernet(base64.urlsafe_b64encode(derived))


def check_owner(request: Request):
    expected = os.getenv("API_SECRET_TOKEN", "")
    if not expected or not hmac.compare_digest(request.headers.get("X-API-Token", "").encode(), expected.encode()):
        raise HTTPException(401, "需要 MyDaily 设置中的访问口令")


@owner.post("/connect", include_in_schema=False)
def connect(keys: Keys, request: Request):
    check_owner(request)
    payload = {name: getattr(keys, name).get_secret_value() for name in Keys.model_fields}
    token = cipher().encrypt(json.dumps(payload).encode()).decode()
    token_file.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", dir=token_file.parent, delete=False) as tmp:
        tmp.write(token)
    Path(tmp.name).replace(token_file)
    return JSONResponse({"token":token}, headers={"Cache-Control":"no-store"})


@owner.get("/connection", include_in_schema=False)
def connection(request: Request):
    check_owner(request)
    if not token_file.exists():
        raise HTTPException(404, "请从备份恢复连接或重新导入训记 Skill")
    return JSONResponse({"token":token_file.read_text()}, headers={"Cache-Control":"no-store"})


class FoodLog(BaseModel):
    entry_id: str = Field(pattern=r"^[a-zA-Z0-9-]{6,80}$")
    day: date
    meal: Literal["早餐", "午饭", "晚餐", "加餐", "练前餐", "练后餐"]
    name: str = Field(min_length=1, max_length=200)
    grams: float = Field(gt=0, le=10000)
    kcal: float = Field(ge=0, le=1000)
    fat: float = Field(ge=0, le=100)
    carb: float = Field(ge=0, le=100)
    protein: float = Field(ge=0, le=100)
    uniquekey: str | None = Field(default=None, max_length=300)
    dry_run: bool = False


@owner.post("/food-log", include_in_schema=False)
def sync_food_log(entry: FoodLog, request: Request):
    check_owner(request)
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    try:
        if scheme.lower() != "bearer" or len(token) > 12000:
            raise InvalidToken()
        key = json.loads(cipher().decrypt(token.encode()))["diet"]
    except (InvalidToken, ValueError, KeyError) as exc:
        raise HTTPException(401, "请重新连接训记") from exc
    meal_types = {"早餐":"morning", "午饭":"noon", "晚餐":"night", "加餐":"noon-added",
                  "练前餐":"preworkout", "练后餐":"postworkout"}
    # Use the same upstream record id even if a response was lost after a successful write.
    record_id = "open:" + hashlib.sha256(("mydaily/" + entry.entry_id).encode()).hexdigest()[:16]
    food = {"record_id":record_id, "date":entry.day.isoformat(), "meal_type":meal_types[entry.meal],
            "name":entry.name, "amount":entry.grams, "unit":"g",
            "ntr":{"cal":entry.kcal, "fat":entry.fat, "carb":entry.carb, "protein":entry.protein}}
    if entry.uniquekey:
        food["uniquekey"] = entry.uniquekey
    payload = {"client_request_id":"mydaily-" + entry.entry_id, "dry_run":entry.dry_run, "foods":[food]}
    try:
        response = httpx.post("https://eatings.xunjiapp.cn/open/food/upsert_gzip", json=payload,
                              headers={"Authorization":"Bearer " + key}, timeout=20)
        if response.status_code == 429:
            raise HTTPException(429, "训记限频，稍后重试")
        response.raise_for_status()
        result = response.json()
        res = result.get("res")
        if result.get("success") is not True or not isinstance(res, dict):
            raise HTTPException(422, "训记未接受记录，请核对食物或授权")
        records = ((res.get("day") or {}).get("foods") or {}).get("records", [])
        if not any(r.get("record_id") == record_id for r in records) or (
            not entry.dry_run and res.get("upserted") is not True
        ):
            raise HTTPException(502, "尚未确认训记保存结果")
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(502, "暂时无法连接训记") from exc
    if not entry.dry_run:
        with lock:
            for idx in list(cache):
                if idx[1] == "https://eatings.xunjiapp.cn/open/food/query_gzip":
                    del cache[idx]
    return {"record_id":record_id, "dry_run":entry.dry_run}


async def authorize(request: Request, call_next):
    path = request.url.path.rstrip("/")
    if request.method == "OPTIONS" or not (path == "/mcp" or path.startswith(("/mcp/", "/agent/v1/"))):
        return await call_next(request)
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    try:
        if scheme.lower() != "bearer" or len(token) > 12000:
            raise InvalidToken()
        data = json.loads(cipher().decrypt(token.encode()))
    except (InvalidToken, ValueError, HTTPException):
        return JSONResponse({"detail":"请配置 MyDaily 训记只读 Bearer 令牌"}, status_code=401)
    reset = credentials.set(data)
    try:
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response
    finally:
        credentials.reset(reset)


def query(scope: str, url: str, body: dict):
    key = credentials.get()[scope]
    index = (hashlib.sha256(key.encode()).digest(), url, json.dumps(body, sort_keys=True))
    with lock:
        hit = cache.get(index)
        if hit and hit[0] > time.monotonic():
            return hit[1]
    try:
        response = httpx.post(url, json=body, headers={"Authorization": "Bearer " + key}, timeout=20)
        if response.status_code == 429:
            raise HTTPException(429, "训记限频，请稍后重试", headers={"Retry-After":"15"})
        response.raise_for_status()
        value = response.json()
        if value.get("success") is False or not isinstance(value.get("res"), (dict, list)):
            raise HTTPException(502, "训记未返回数据，请核对授权或会员状态")
        result = value["res"]
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(502, "训记请求失败，请检查连接或更新 Skill") from exc
    with lock:
        if len(cache) >= 64:
            cache.pop(next(iter(cache)))
        cache[index] = (time.monotonic() + 30, result)
    return result


def interval(start: date, end: date):
    if end < start or (end - start) > timedelta(days=365):
        raise HTTPException(422, "结束日期须在开始日期之后，且跨度不超过一年")
    return {"start_date":start.isoformat(), "end_date":end.isoformat()}


@mcp.tool()
@reads.get("/diet")
def diet(start: date, end: date):
    """读取指定日期范围的训记饮食记录，含餐次及食物明细。"""
    return query("diet", "https://eatings.xunjiapp.cn/open/food/query_gzip",
                 {**interval(start,end), "include_detail":True})


@mcp.tool()
@reads.get("/foods")
def foods(keyword: str):
    """按名称搜索官方食物，每 100 克营养值位于 ntr。"""
    if not 1 <= len(keyword.strip()) <= 80:
        raise HTTPException(422, "请输入 1 至 80 字的食物名")
    return query("search", "https://api.xunjiapp.cn/open_agent/food/search_gzip", {"keyword":keyword.strip(),"limit":8})


@mcp.tool()
@reads.get("/training")
def training(day: date, full: bool = False):
    """读取一天训练。full 可返回完整组、备注和心率。"""
    return query("training","https://trains.xunjiapp.cn/api_trains_for_llm_v2",
                 {"datestr":day.isoformat(),"schema_version":"train_open_api_v2","include_full_data":full})


@mcp.tool()
@reads.get("/body")
def body(start: date, end: date, metric: str = "", offset: int = 0):
    """读取体重 weight、体脂 bodyfat 或围度；metric 留空读取全部类型，每页 500 条。"""
    if offset < 0:
        raise HTTPException(422, "offset 不能小于零")
    payload = {**interval(start,end), "include_latest":False,"include_records":True,"limit":500,"offset":offset}
    if metric:
        payload["types"] = [metric]
    return query("body","https://api.xunjiapp.cn/open/body/query_gzip",payload)


@mcp.tool()
@reads.get("/plans")
def plans(plan_ref: str = ""):
    """列出官方训练计划，或按返回的 plan_ref 读取计划详情。"""
    payload = {"schema_version":"plan_open_api_v1","action":"list"}
    if plan_ref:
        payload.update(action="get", plan_ref=plan_ref)
    return query("training","https://api.xunjiapp.cn/open/plan/query_gzip",payload)


@mcp.tool()
@reads.get("/templates")
def templates():
    """读取训记 Agent 个人模板文件夹和模板。"""
    return query("templates","https://trains.xunjiapp.cn/api_agent_templates_sync_for_llm_v2",{})
