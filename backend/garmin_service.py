from __future__ import annotations

import calendar
import json
import math
import os
import re
import time
from functools import wraps
from threading import RLock
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, date, timezone, timedelta
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from garminconnect import (
    Garmin,
    GarminConnectAuthenticationError,
    GarminConnectConnectionError,
    GarminConnectTooManyRequestsError,
)

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"
TOKEN_DIR = BASE_DIR / ".garmin_tokens"
ACT_DETAIL_CACHE_DIR = BASE_DIR / "data" / "activity_detail_cache"
ACT_FULL_CACHE_DIR = BASE_DIR / "data" / "activity_full_cache"
ALL_ACTS_CACHE_FILE = BASE_DIR / "data" / "all_activities_cache.json"

ACTIVITY_CACHE_LOCK = RLock()

def serialized_cache(function):
    @wraps(function)
    def wrapped(*args, **kwargs):
        with ACTIVITY_CACHE_LOCK:
            return function(*args, **kwargs)
    return wrapped

@serialized_cache
def clear_activity_caches() -> int:
    # Strictly scoped, derived data only. Never touch tokens, credentials or user diaries.
    folders = [ACT_DETAIL_CACHE_DIR, ACT_FULL_CACHE_DIR,
               BASE_DIR / "data" / "strength_analytics", BASE_DIR / "data" / "run_routes",
               BASE_DIR / "data" / "garmin_cache", BASE_DIR / "data" / "brief_cache"]
    count = 0
    for folder in folders:
        if folder.exists():
            for path in folder.glob("*.json"):
                path.unlink(missing_ok=True)
                count += 1
    if ALL_ACTS_CACHE_FILE.exists():
        ALL_ACTS_CACHE_FILE.unlink()
        count += 1
    return count

CN_TZ = timezone(timedelta(hours=8))

EXERCISE_CN_MAP = {
    "BARBELL_BENCH_PRESS": "杠铃卧推",
    "DUMBBELL_BENCH_PRESS": "哑铃卧推",
    "INCLINE_BENCH_PRESS": "上斜卧推",
    "BENCH_PRESS": "卧推",
    "BACK_SQUAT": "杠铃深蹲",
    "GOBLET_SQUAT": "高脚杯深蹲",
    "SQUAT": "深蹲",
    "ROMANIAN_DEADLIFT": "罗马尼亚硬拉",
    "CONVENTIONAL_DEADLIFT": "传统硬拉",
    "DEADLIFT": "硬拉",
    "LAT_PULLDOWN": "高位下拉",
    "PULL_UP": "引体向上",
    "CHIN_UP": "反手引体",
    "BENT_OVER_ROW": "俯身划船",
    "SEATED_CABLE_ROW": "坐姿划船",
    "DUMBBELL_ROW": "哑铃划船",
    "ROW": "划船",
    "OVERHEAD_PRESS": "站姿肩推",
    "DUMBBELL_SHOULDER_PRESS": "哑铃肩推",
    "SHOULDER_PRESS": "推肩",
    "LATERAL_RAISE": "侧平举",
    "BICEPS_CURL": "二头弯举",
    "DUMBBELL_BICEPS_CURL": "哑铃弯举",
    "CURL": "弯举",
    "TRICEPS_PRESSDOWN": "三头下压",
    "TRICEPS_EXTENSION": "三头臂屈伸",
    "LEG_PRESS": "腿举/倒蹬",
    "LEG_EXTENSION": "坐姿腿屈伸",
    "LEG_CURL": "俯卧腿弯举",
    "LUNGE": "箭步蹲",
    "CALF_RAISE": "提踵",
    "PUSH_UP": "俯卧撑",
    "DIP": "双杠臂屈伸",
    "PLANK": "平板支撑",
    "CRUNCH": "卷腹",
    "SIT_UP": "仰卧起坐",
    "FLY": "夹胸/飞鸟",
    "HIP_THRUST": "臀推",
}


def _format_duration_cn(seconds: int | float | None) -> str | None:
    if seconds is None or seconds <= 0:
        return None
    total_minutes = int(round(seconds / 60))
    hours, minutes = divmod(total_minutes, 60)
    if hours > 0:
        return f"{hours}小时{minutes:02d}分"
    return f"{minutes}分钟"


def _format_race_clock(seconds: int | float | None) -> str | None:
    if not seconds or seconds <= 0:
        return None
    sec = int(round(float(seconds)))
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    if h > 0:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m}:{s:02d}"


def _ms_to_clock_cn(ts_ms: int | float | None, is_gmt: bool = False) -> str | None:
    if not ts_ms:
        return None
    try:
        if is_gmt:
            dt = datetime.fromtimestamp(ts_ms / 1000, tz=timezone.utc).astimezone(CN_TZ)
        else:
            dt = datetime.fromtimestamp(ts_ms / 1000, tz=timezone.utc)
        return dt.strftime("%H:%M")
    except Exception:
        return None


def create_garmin_client(prompt_mfa_fn=None) -> Garmin:
    """Create and authenticate a Garmin client (defaults to China server)."""
    load_dotenv(ENV_PATH, override=True)

    email = (os.getenv("GARMIN_EMAIL") or "").strip()
    password = (os.getenv("GARMIN_PASSWORD") or "").strip()
    is_cn = (os.getenv("GARMIN_IS_CN", "true").strip().lower() in ("1", "true", "yes"))
    token_json_env = (os.getenv("GARMIN_TOKEN_JSON") or "").strip()

    TOKEN_DIR.mkdir(parents=True, exist_ok=True)
    token_file = TOKEN_DIR / "garmin_tokens.json"

    if token_json_env and not token_file.exists():
        try:
            token_file.write_text(token_json_env, encoding="utf-8")
        except Exception:
            pass

    if prompt_mfa_fn is None:
        prompt_mfa_fn = lambda: input("请输入佳明发送的邮箱/短信两步验证码 (MFA): ").strip()

    client = Garmin(
        email=email or None,
        password=password or None,
        is_cn=is_cn,
        prompt_mfa=prompt_mfa_fn,
    )
    client.login(str(TOKEN_DIR))
    return client


def _safe_call(label: str, fn, *args, **kwargs) -> tuple[Any, str | None]:
    try:
        return fn(*args, **kwargs), None
    except Exception as exc:
        return None, f"{label}: {exc}"


def _translate_exercise_name(raw_name: str | None, raw_cat: str | None) -> str:
    for key in (raw_name, raw_cat):
        if key and key.upper() in EXERCISE_CN_MAP:
            return EXERCISE_CN_MAP[key.upper()]
    for key in (raw_name, raw_cat):
        if key:
            for k, cn in EXERCISE_CN_MAP.items():
                if k in key.upper():
                    return cn
            return key.replace("_", " ").title()
    return "力量动作"


def _fetch_activity_enrichment(client: Garmin, act_id: str, type_key: str) -> dict[str, Any]:
    """Fetch & permanently cache immutable HR zones and strength exercise sets for a workout."""
    if not act_id:
        return {}
    ACT_DETAIL_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_path = ACT_DETAIL_CACHE_DIR / f"{act_id}.json"
    if cache_path.exists():
        try:
            return json.loads(cache_path.read_text(encoding="utf-8"))
        except Exception:
            pass

    result: dict[str, Any] = {"hr_zones": [], "strength_sets": []}

    # 1. HR Zones
    zones_raw, _ = _safe_call("hr_zones", client.get_activity_hr_in_timezones, act_id)
    if isinstance(zones_raw, list) and zones_raw:
        zone_labels = {
            1: "Z1 热身放松",
            2: "Z2 燃脂有氧",
            3: "Z3 心肺耐力",
            4: "Z4 乳酸阈值",
            5: "Z5 无氧极限",
        }
        total_z_sec = sum(float(z.get("secsInZone") or 0) for z in zones_raw if isinstance(z, dict))
        if total_z_sec > 0:
            parsed_zones = []
            for z in sorted(zones_raw, key=lambda x: x.get("zoneNumber") or 0):
                z_num = int(z.get("zoneNumber") or 0)
                if z_num < 1 or z_num > 5:
                    continue
                secs = float(z.get("secsInZone") or 0)
                pct = round((secs / total_z_sec) * 100, 1)
                mins_txt = f"{int(secs // 60)}分{int(secs % 60):02d}秒" if secs >= 60 else f"{int(round(secs))}秒"
                parsed_zones.append(
                    {
                        "zone": z_num,
                        "label": zone_labels.get(z_num, f"区间 {z_num}"),
                        "low_bpm": z.get("zoneLowBoundary"),
                        "seconds": round(secs, 1),
                        "duration_text": mins_txt,
                        "percent": pct,
                    }
                )
            result["hr_zones"] = parsed_zones

    # 2. Strength Exercise Sets
    if "strength" in type_key:
        ex_raw, _ = _safe_call("exercise_sets", client.get_activity_exercise_sets, act_id)
        if isinstance(ex_raw, dict):
            sets_list = ex_raw.get("exerciseSets") or []
            parsed_sets = []
            set_idx = 0
            for s in sets_list:
                if not isinstance(s, dict) or s.get("setType") != "ACTIVE":
                    continue
                set_idx += 1
                exs = s.get("exercises") or []
                top_ex = exs[0] if exs and isinstance(exs[0], dict) else {}
                ex_cn = _translate_exercise_name(top_ex.get("name"), top_ex.get("category"))
                reps = s.get("repetitionCount")
                w_grams = s.get("weight")
                w_kg = round(float(w_grams) / 1000.0, 1) if w_grams and float(w_grams) > 0 else None
                parsed_sets.append(
                    {
                        "set_no": set_idx,
                        "exercise": ex_cn,
                        "weight_kg": w_kg,
                        "reps": int(reps) if reps is not None else None,
                    }
                )
            result["strength_sets"] = parsed_sets

    try:
        cache_path.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass
    return result


def _parse_workout(act: dict[str, Any], enrichment: dict[str, Any] | None = None) -> dict[str, Any]:
    act_type_obj = act.get("activityType") or {}
    type_key = (act_type_obj.get("typeKey") or "other").lower()

    category_map = {
        "running": "跑步",
        "street_running": "街道路跑",
        "treadmill_running": "跑步机",
        "trail_running": "越野跑",
        "track_running": "场地跑",
        "indoor_running": "室内跑",
        "virtual_run": "虚拟跑",
        "ultra_run": "超级马拉松",
        "strength_training": "力量训练",
        "indoor_cardio": "室内有氧",
        "cardio": "有氧健身",
        "hiit": "HIIT",
        "road_biking": "公路骑行",
        "cycling": "骑行",
        "indoor_cycling": "动感单车",
        "mountain_biking": "山地骑行",
        "walking": "徒步/步行",
        "hiking": "徒步登山",
        "lap_swimming": "泳池游泳",
        "open_water_swimming": "公开水域游泳",
        "yoga": "瑜伽",
        "elliptical": "椭圆机",
        "stair_climbing": "爬楼机",
    }
    category_cn = category_map.get(type_key, "运动训练")

    start_local = str(act.get("startTimeLocal") or "")
    date_part = start_local[:10] if len(start_local) >= 10 else ""
    time_part = start_local[11:16] if len(start_local) >= 16 else "运动"

    dur_sec = float(act.get("duration") or 0)
    dur_min = max(1, int(round(dur_sec / 60))) if dur_sec > 0 else 0
    dist_m = float(act.get("distance") or 0)
    dist_km = round(dist_m / 1000.0, 2) if dist_m >= 50 else None

    pace_text = None
    if dist_km and dist_km > 0 and dur_sec > 0 and ("run" in type_key or "walk" in type_key or "hik" in type_key):
        sec_per_km = int(round(dur_sec / dist_km))
        p_min, p_sec = divmod(sec_per_km, 60)
        if p_min < 30:
            pace_text = f"{p_min}'{p_sec:02d}\"/km"

    kcal = int(round(float(act.get("calories") or 0))) if act.get("calories") else None
    avg_hr = int(round(float(act.get("averageHR")))) if act.get("averageHR") else None
    max_hr = int(round(float(act.get("maxHR")))) if act.get("maxHR") else None
    total_sets = act.get("totalSets")
    total_reps = act.get("totalReps")
    aero = round(float(act.get("aerobicTrainingEffect")), 1) if act.get("aerobicTrainingEffect") else None
    load = int(round(float(act.get("activityTrainingLoad")))) if act.get("activityTrainingLoad") else None
    vo2 = round(float(act.get("vO2MaxValue")), 1) if act.get("vO2MaxValue") else None

    parts: list[str] = []
    if dist_km:
        parts.append(f"{dist_km} km")
    if pace_text:
        parts.append(f"配速 {pace_text}")
    if total_sets:
        parts.append(f"{total_sets} 组" + (f" / {total_reps} 次" if total_reps else ""))
    if avg_hr:
        parts.append(f"均心 {avg_hr} bpm")
    if kcal:
        parts.append(f"{kcal} 千卡")
    if aero and aero >= 1.5:
        parts.append(f"有氧 {aero}")

    enrich = enrichment or {}
    return {
        "id": str(act.get("activityId") or ""),
        "name": act.get("activityName") or category_cn,
        "type_key": type_key,
        "category_cn": category_cn,
        "date": date_part,
        "start_time": time_part,
        "duration_minutes": dur_min,
        "duration_seconds": dur_sec,
        "duration_text": _format_duration_cn(dur_sec) or f"{dur_min}分",
        "distance_km": dist_km,
        "pace_text": pace_text,
        "calories": kcal,
        "avg_hr": avg_hr,
        "max_hr": max_hr,
        "total_sets": total_sets,
        "total_reps": total_reps,
        "aerobic_effect": aero,
        "training_load": load,
        "vo2max": vo2,
        "summary_line": " · ".join(parts) if parts else (_format_duration_cn(dur_sec) or "已完成训练"),
        "hr_zones": enrich.get("hr_zones") or [],
        "strength_sets": enrich.get("strength_sets") or [],
    }


def log_weight_to_garmin(client: Garmin, weight_kg: float) -> dict[str, Any]:
    res = client.add_weigh_in(weight=round(float(weight_kg), 2), unitKey="kg")
    return {"ok": True, "weight_kg": round(float(weight_kg), 2), "garmin_response": res}


def log_hydration_to_garmin(client: Garmin, amount_ml: float, target_date: str | None = None) -> dict[str, Any]:
    cdate = target_date or datetime.now(CN_TZ).date().isoformat()
    res = client.add_hydration_data(value_in_ml=float(amount_ml), cdate=cdate)
    return {"ok": True, "added_ml": float(amount_ml), "date": cdate, "garmin_response": res}


# --- WGS-84 to GCJ-02 (Mars Coordinates) for accurate Apple Maps alignment in Mainland China ---
def _out_of_china(lat: float, lon: float) -> bool:
    return not (73.66 < lon < 135.05 and 18.16 < lat < 53.55)


def _transform_lat(x: float, y: float) -> float:
    ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * math.sqrt(abs(x))
    ret += (20.0 * math.sin(6.0 * x * math.pi) + 20.0 * math.sin(2.0 * x * math.pi)) * 2.0 / 3.0
    ret += (20.0 * math.sin(y * math.pi) + 40.0 * math.sin(y / 3.0 * math.pi)) * 2.0 / 3.0
    ret += (160.0 * math.sin(y / 12.0 * math.pi) + 320 * math.sin(y * math.pi / 30.0)) * 2.0 / 3.0
    return ret


def _transform_lon(x: float, y: float) -> float:
    ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * math.sqrt(abs(x))
    ret += (20.0 * math.sin(6.0 * x * math.pi) + 20.0 * math.sin(2.0 * x * math.pi)) * 2.0 / 3.0
    ret += (20.0 * math.sin(x * math.pi) + 40.0 * math.sin(x / 3.0 * math.pi)) * 2.0 / 3.0
    ret += (150.0 * math.sin(x / 12.0 * math.pi) + 300.0 * math.sin(x / 30.0 * math.pi)) * 2.0 / 3.0
    return ret


def wgs84_to_gcj02(lat: float, lon: float) -> tuple[float, float]:
    if _out_of_china(lat, lon):
        return lat, lon
    a = 6378245.0
    ee = 0.00669342162296594323
    d_lat = _transform_lat(lon - 105.0, lat - 35.0)
    d_lon = _transform_lon(lon - 105.0, lat - 35.0)
    rad_lat = lat / 180.0 * math.pi
    magic = math.sin(rad_lat)
    magic = 1 - ee * magic * magic
    sqrt_magic = math.sqrt(magic)
    d_lat = (d_lat * 180.0) / ((a * (1 - ee)) / (magic * sqrt_magic) * math.pi)
    d_lon = (d_lon * 180.0) / (a / sqrt_magic * math.cos(rad_lat) * math.pi)
    return round(lat + d_lat, 6), round(lon + d_lon, 6)


def _speed_to_pace_sec(speed_mps: float | None) -> int | None:
    if not speed_mps or speed_mps <= 0.35:
        return None
    sec_per_km = int(round(1000.0 / float(speed_mps)))
    return sec_per_km if 120 <= sec_per_km <= 1500 else None


def _pace_sec_to_str(pace_sec: int | float | None) -> str | None:
    if not pace_sec or pace_sec <= 0:
        return None
    m, s = divmod(int(round(float(pace_sec))), 60)
    return f"{m}'{s:02d}\""


def _te_score_desc_cn(score: float | None, is_anaerobic: bool = False) -> str:
    if score is None:
        return "暂无"
    v = float(score)
    if v < 1.0:
        return "无无氧收益" if is_anaerobic else "轻微恢复"
    if v < 2.0:
        return "轻微收益"
    if v < 3.0:
        return "维持体能"
    if v < 4.0:
        return "有效提升"
    if v < 5.0:
        return "显著提升"
    return "过度负荷"


@serialized_cache
def fetch_run_route(client: Garmin, activity_id: int) -> list[dict[str, float]]:
    from tempfile import NamedTemporaryFile
    folder = BASE_DIR / "data" / "run_routes"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{activity_id}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf8"))
    payload = client.get_activity_map_details(activity_id, 1200, 0)
    track = payload.get("gPolyline") or {}
    encoded = track.get("encodedSamples") or ""
    coords = []
    pos = lat = lon = 0
    while pos < len(encoded):
        delta = []
        for _ in range(2):
            value = shift = 0
            while True:
                byte = ord(encoded[pos]) - 63
                pos += 1
                value |= (byte & 31) << shift
                if byte < 32:
                    break
                shift += 5
            delta.append(~(value >> 1) if value & 1 else value >> 1)
        lat += delta[0]
        lon += delta[1]
        glat, glon = wgs84_to_gcj02(lat / 100000, lon / 100000)
        coords.append({"latitude": round(glat, 6), "longitude": round(glon, 6)})
    if coords:
        with NamedTemporaryFile(mode="w", encoding="utf8", dir=folder, delete=False) as tmp:
            json.dump(coords, tmp)
        Path(tmp.name).replace(path)
    return coords


def running_records(client: Garmin, sport: str = "running") -> list[dict[str, str]]:
    labels = {1: "1 公里", 2: "1 英里", 3: "5 公里", 4: "10 公里", 5: "半程马拉松", 6: "马拉松", 7: "最长距离"}
    if sport == "cycling":
        labels = {8: "最长骑行", 9: "最大累计爬升", 10: "最大平均功率（20分钟）", 11: "最快40公里"}
    rows, _ = _safe_call("personal records", client.get_personal_record)
    records = []
    for row in rows or []:
        key = row.get("typeId")
        if key not in labels or not row.get("activityId") or not _matches_sport(row.get("activityType") or "", sport):
            continue
        value = row.get("value")
        if not value:
            continue
        seconds = round(value)
        result = f"{seconds // 60}:{seconds % 60:02d}"
        if seconds >= 3600:
            result = f"{seconds // 3600}:{seconds // 60 % 60:02d}:{seconds % 60:02d}"
        if key in (7, 8):
            result = f"{value / 1000:.2f} km"
        if key == 9:
            result = f"{value:.0f} m"
        if key == 10:
            result = f"{value:.0f} W"
        records.append({"label": labels[key], "result": result, "activity_id": str(row["activityId"])})
    return records


@serialized_cache
def fetch_workout_detail(client: Garmin, activity_id: str) -> dict[str, Any]:
    """Fetch full deep-dive workout analytics (GPS route, splits, HR/Pace/Elevation curves, Running Dynamics)."""
    ACT_FULL_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = ACT_FULL_CACHE_DIR / f"v6-{activity_id}.json"
    if cache_file.exists():
        try:
            return json.loads(cache_file.read_text(encoding="utf-8"))
        except Exception:
            pass

    with ThreadPoolExecutor(max_workers=4) as pool:
        f_act = pool.submit(_safe_call, "activity", client.get_activity, activity_id)
        f_splits = pool.submit(_safe_call, "splits", client.get_activity_splits, activity_id)
        f_det = pool.submit(_safe_call, "details", client.get_activity_details, activity_id, 120, 300)
        f_enrich = pool.submit(_fetch_activity_enrichment, client, str(activity_id), "strength_or_run")

        act_raw, _ = f_act.result()
        splits_raw, _ = f_splits.result()
        det_raw, _ = f_det.result()
        enrich = f_enrich.result()

    act_raw = act_raw if isinstance(act_raw, dict) else {}
    splits_raw = splits_raw if isinstance(splits_raw, dict) else {}
    det_raw = det_raw if isinstance(det_raw, dict) else {}

    summary = act_raw.get("summaryDTO") or {}
    act_type_dto = act_raw.get("activityTypeDTO") or {}
    type_key = str(act_type_dto.get("typeKey") or "running").lower()

    # If strength sets weren't fetched yet and it's a strength workout
    if "strength" in type_key and not enrich.get("strength_sets"):
        enrich = _fetch_activity_enrichment(client, str(activity_id), type_key)

    dur_sec = float(summary.get("duration") or 0)
    mov_sec = float(summary.get("movingDuration") or dur_sec)
    dist_m = float(summary.get("distance") or 0)
    dist_km = round(dist_m / 1000.0, 2) if dist_m > 0 else 0.0

    avg_pace_s = _speed_to_pace_sec(summary.get("averageSpeed"))
    mov_pace_s = _speed_to_pace_sec(summary.get("averageMovingSpeed"))
    max_pace_s = _speed_to_pace_sec(summary.get("maxSpeed"))

    te_label_map = {
        "AEROBIC_BASE": "基础有氧",
        "RECOVERY": "恢复训练",
        "TEMPO": "节奏训练",
        "LACTATE_THRESHOLD": "乳酸阈值",
        "VO2MAX": "最大摄氧量",
        "ANAEROBIC_CAPACITY": "无氧能力",
        "SPEED": "速度冲刺",
        "UNKNOWN": "综合训练",
    }
    raw_te_label = str(summary.get("trainingEffectLabel") or "UNKNOWN")
    aero_val = round(float(summary["trainingEffect"]), 1) if summary.get("trainingEffect") is not None else None
    anaero_val = (
        round(float(summary["anaerobicTrainingEffect"]), 1)
        if summary.get("anaerobicTrainingEffect") is not None
        else None
    )

    # 1. GPS Route Polyline (converted to GCJ-02 for Mainland China Apple Maps)
    raw_poly = ((det_raw.get("geoPolylineDTO") or {}).get("polyline")) or []
    route_coords: list[dict[str, float]] = []
    for pt in raw_poly:
        if isinstance(pt, dict) and pt.get("lat") is not None and pt.get("lon") is not None:
            glat, glon = wgs84_to_gcj02(float(pt["lat"]), float(pt["lon"]))
            route_coords.append({"latitude": glat, "longitude": glon})

    if len(route_coords) < 2 and (_matches_sport(type_key, "running") or _matches_sport(type_key, "cycling")):
        fallback, _ = _safe_call("route", fetch_run_route, client, int(activity_id))
        route_coords = fallback or []

    map_region = None
    if route_coords:
        lats = [p["latitude"] for p in route_coords]
        lons = [p["longitude"] for p in route_coords]
        min_lat, max_lat = min(lats), max(lats)
        min_lon, max_lon = min(lons), max(lons)
        map_region = {
            "latitude": round((min_lat + max_lat) / 2, 6),
            "longitude": round((min_lon + max_lon) / 2, 6),
            "latitudeDelta": round(max(0.004, (max_lat - min_lat) * 1.45), 6),
            "longitudeDelta": round(max(0.004, (max_lon - min_lon) * 1.45), 6),
        }

    # 2. Per-km Splits (lapDTOs)
    laps_raw = splits_raw.get("lapDTOs") or []
    parsed_splits: list[dict[str, Any]] = []
    for i, lap in enumerate(laps_raw):
        if not isinstance(lap, dict):
            continue
        l_dist_m = float(lap.get("distance") or 0)
        l_dur_s = float(lap.get("duration") or 0)
        if l_dist_m <= 10 and l_dur_s <= 5:
            continue
        l_dist_km = round(l_dist_m / 1000.0, 2)
        l_pace_s = int(round(l_dur_s / (l_dist_m / 1000.0))) if l_dist_m >= 80 else _speed_to_pace_sec(lap.get("averageSpeed"))
        parsed_splits.append(
            {
                "lap_no": int(lap.get("lapIndex") or (i + 1)),
                "distance_km": l_dist_km,
                "duration_sec": round(l_dur_s, 1),
                "pace_sec": l_pace_s,
                "pace_text": _pace_sec_to_str(l_pace_s) or "--",
                "avg_hr": int(round(float(lap["averageHR"]))) if lap.get("averageHR") else None,
                "max_hr": int(round(float(lap["maxHR"]))) if lap.get("maxHR") else None,
                "speed_kmh": round(l_dist_m / l_dur_s * 3.6, 2) if l_dur_s > 0 else None,
                "cycling_cadence": int(round(float(lap["averageBikeCadence"]))) if lap.get("averageBikeCadence") is not None else None,
                "cadence": int(round(float(lap["averageRunCadence"]))) if lap.get("averageRunCadence") else None,
                "stride_cm": round(float(lap["strideLength"]), 1) if lap.get("strideLength") else None,
                "gct_ms": int(round(float(lap["groundContactTime"]))) if lap.get("groundContactTime") else None,
                "vert_osc_cm": round(float(lap["verticalOscillation"]), 1) if lap.get("verticalOscillation") else None,
                "elev_gain": int(round(float(lap["elevationGain"]))) if lap.get("elevationGain") is not None else 0,
                "power_w": int(round(float(lap["averagePower"]))) if lap.get("averagePower") else None,
            }
        )

    # 3. Time-Series Curves (Heart Rate, Pace, Elevation, Cadence/Stride)
    descriptors = det_raw.get("metricDescriptors") or []
    idx_map = {d.get("key"): d.get("metricsIndex") for d in descriptors if isinstance(d, dict) and d.get("key")}
    detail_rows = det_raw.get("activityDetailMetrics") or []

    hr_series: list[float] = []
    pace_series: list[float] = []
    speed_series: list[float] = []
    elev_series: list[float] = []
    time_labels: list[str] = []

    i_hr = idx_map.get("directHeartRate")
    i_spd = idx_map.get("directSpeed")
    i_elev = idx_map.get("directElevation")
    i_dur = idx_map.get("sumDuration") if idx_map.get("sumDuration") is not None else idx_map.get("sumElapsedDuration")

    last_valid_pace = mov_pace_s or avg_pace_s or 420
    moving_cadences: list[float] = []
    i_dcad = idx_map.get("directDoubleCadence")

    for row in detail_rows:
        arr = row.get("metrics") if isinstance(row, dict) else None
        if not isinstance(arr, list):
            continue

        if i_dur is not None and i_dur < len(arr) and arr[i_dur] is not None:
            t_sec = int(round(float(arr[i_dur])))
            tm, ts = divmod(t_sec, 60)
            th, tm = divmod(tm, 60)
            time_labels.append(f"{th}:{tm:02d}:{ts:02d}" if th > 0 else f"{tm:02d}:{ts:02d}")

        if i_hr is not None and i_hr < len(arr) and arr[i_hr] and float(arr[i_hr]) > 35:
            hr_series.append(round(float(arr[i_hr]), 1))

        if i_spd is not None and i_spd < len(arr) and arr[i_spd] is not None:
            spd = float(arr[i_spd])
            speed_series.append(round(max(0, spd) * 3.6, 2))
            if spd >= 1.1:  # faster than ~15'09"/km (actual running/brisk movement)
                p_s = min(720, max(160, int(round(1000.0 / spd))))
                last_valid_pace = p_s
                pace_series.append(float(p_s))
            elif pace_series:
                # Smooth over brief red-light pause instead of huge vertical spike
                pace_series.append(float(min(720, last_valid_pace)))

        if i_elev is not None and i_elev < len(arr) and arr[i_elev] is not None:
            elev_series.append(round(float(arr[i_elev]), 1))

        if i_dcad is not None and i_dcad < len(arr) and arr[i_dcad] and float(arr[i_dcad]) > 120:
            moving_cadences.append(float(arr[i_dcad]))

    avg_moving_cadence = (
        int(round(sum(moving_cadences) / len(moving_cadences)))
        if moving_cadences
        else (int(round(float(summary["averageRunCadence"]))) if summary.get("averageRunCadence") else None)
    )

    x_ticks = []
    if time_labels:
        n = len(time_labels)
        for pos in (0, n // 4, n // 2, (3 * n) // 4, n - 1):
            x_ticks.append(time_labels[min(n - 1, pos)])

    split_source, split_warning, split_time_basis = "laps", None, None
    if "cycl" in type_key or "bik" in type_key:
        from cycling_splits import fetch_cycling_splits
        try:
            parsed_splits, split_time_basis = fetch_cycling_splits(client, activity_id, summary.get("distance"))
            split_source = "fit-records"
        except Exception:
            parsed_splits = []
            split_source = "unavailable"
            split_warning = "暂时无法读取原始 FIT 距离与时间采样，未使用整圈均值估算每公里速度，请稍后重试。"

    detail_payload = {
        "id": str(activity_id),
        "name": act_raw.get("activityName") or "运动详情",
        "type_key": type_key,
        "start_time_local": str(summary.get("startTimeLocal") or "")[:16].replace("T", " "),
        "overview": {
            "distance_km": dist_km,
            "duration_text": _format_race_clock(dur_sec) or "--",
            "moving_duration_text": _format_race_clock(mov_sec) or "--",
            "avg_speed_kmh": round(float(summary["averageSpeed"]) * 3.6, 2) if summary.get("averageSpeed") is not None else None,
            "moving_speed_kmh": round(float(summary["averageMovingSpeed"]) * 3.6, 2) if summary.get("averageMovingSpeed") is not None else None,
            "max_speed_kmh": round(float(summary["maxSpeed"]) * 3.6, 2) if summary.get("maxSpeed") is not None else None,
            "avg_pace": _pace_sec_to_str(avg_pace_s),
            "moving_pace": _pace_sec_to_str(mov_pace_s),
            "max_pace": _pace_sec_to_str(max_pace_s),
            "calories": int(round(float(summary["calories"]))) if summary.get("calories") else None,
            "avg_hr": int(round(float(summary["averageHR"]))) if summary.get("averageHR") else None,
            "max_hr": int(round(float(summary["maxHR"]))) if summary.get("maxHR") else None,
            "min_hr": int(round(float(summary["minHR"]))) if summary.get("minHR") else None,
            "elevation_gain": int(round(float(summary["elevationGain"]))) if summary.get("elevationGain") is not None else None,
            "elevation_loss": int(round(float(summary["elevationLoss"]))) if summary.get("elevationLoss") is not None else None,
            "min_elevation": round(float(summary["minElevation"]), 1) if summary.get("minElevation") is not None else None,
            "max_elevation": round(float(summary["maxElevation"]), 1) if summary.get("maxElevation") is not None else None,
            "steps": summary.get("steps"),
            "water_estimated_ml": int(round(float(summary["waterEstimated"]))) if summary.get("waterEstimated") else None,
            "bb_drain": summary.get("differenceBodyBattery"),
            "avg_temp_c": round(float(summary["averageTemperature"]), 1) if summary.get("averageTemperature") is not None else None,
        },
        "training_effect": {
            "label_cn": te_label_map.get(raw_te_label, raw_te_label.replace("_", " ").title()),
            "aerobic": aero_val,
            "aerobic_desc": _te_score_desc_cn(aero_val, is_anaerobic=False),
            "anaerobic": anaero_val,
            "anaerobic_desc": _te_score_desc_cn(anaero_val, is_anaerobic=True),
            "training_load": int(round(float(summary["activityTrainingLoad"]))) if summary.get("activityTrainingLoad") else None,
        },
        "running_dynamics": {
            "cycling_cadence": int(round(float(summary["averageBikeCadence"]))) if summary.get("averageBikeCadence") is not None else None,
            "avg_cadence_spm": avg_moving_cadence,
            "overall_cadence_spm": int(round(float(summary["averageRunCadence"]))) if summary.get("averageRunCadence") else None,
            "max_cadence_spm": int(round(float(summary["maxRunCadence"]))) if summary.get("maxRunCadence") else None,
            "stride_length_cm": round(float(summary["strideLength"]), 1) if summary.get("strideLength") else None,
            "ground_contact_time_ms": int(round(float(summary["groundContactTime"]))) if summary.get("groundContactTime") else None,
            "vertical_oscillation_cm": round(float(summary["verticalOscillation"]), 1) if summary.get("verticalOscillation") else None,
            "vertical_ratio_pct": round(float(summary["verticalRatio"]), 1) if summary.get("verticalRatio") else None,
            "avg_power_w": int(round(float(summary["averagePower"]))) if summary.get("averagePower") else None,
            "max_power_w": int(round(float(summary["maxPower"]))) if summary.get("maxPower") else None,
            "norm_power_w": int(round(float(summary["normalizedPower"]))) if summary.get("normalizedPower") else None,
        },
        "route": {
            "has_gps": len(route_coords) >= 2,
            "region": map_region,
            "coordinates": route_coords,
        },
        "splits": parsed_splits,
        "splits_source": split_source,
        "split_warning": split_warning,
        "split_time_basis": split_time_basis,
        "hr_zones": enrich.get("hr_zones") or [],
        "strength_sets": enrich.get("strength_sets") or [],
        "charts": {
            "x_ticks": x_ticks,
            "heart_rate": hr_series,
            "pace_sec": pace_series,
            "speed_kmh": speed_series,
            "elevation_m": elev_series,
        },
    }

    if "strength" in type_key or "fitness_equipment" in type_key:
        from strength_analytics import enrich_strength
        training = {"id": str(activity_id), "date": str(summary.get("startTimeLocal") or "")[:10]}
        enrich_strength(client, [training], _translate_exercise_name)
        detail_payload["strength_summary"] = training

    if split_warning or detail_payload.get("strength_summary", {}).get("sets_available") is False:
        return detail_payload

    try:
        cache_file.write_text(json.dumps(detail_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception:
        pass
    return detail_payload


@serialized_cache
def fetch_daily_health(client: Garmin, target_date: str | None = None) -> dict[str, Any]:
    """Fetch and normalize comprehensive Garmin health, workout, and recovery data."""
    if not target_date:
        target_date = datetime.now(CN_TZ).date().isoformat()

    warnings: list[str] = []
    start_60d = (date.fromisoformat(target_date) - timedelta(days=60)).isoformat()

    tasks = {
        "stats": (client.get_stats, (target_date,)),
        "sleep": (client.get_sleep_data, (target_date,)),
        "bb": (client.get_body_battery, (target_date,)),
        "hr": (client.get_heart_rates, (target_date,)),
        "hrv": (client.get_hrv_data, (target_date,)),
        "hs": (client.connectapi, (f"/healthstatus-service/healthstatus/summary/{target_date}",)),
        "morning_readiness": (client.get_morning_training_readiness, (target_date,)),
        "live_readiness": (client.get_training_readiness, (target_date,)),
        "recent_acts": (client.get_activities, (0, 8)),
        "weigh_ins": (client.get_weigh_ins, (start_60d, target_date)),
        "fit_age": (client.get_fitnessage_data, (target_date,)),
        "train_status": (client.get_training_status, (target_date,)),
        "race_preds": (client.get_race_predictions, ()),
        "naps": (client.get_naps, (target_date,)),
        "hydration": (client.get_hydration_data, (target_date,)),
    }

    results: dict[str, Any] = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        futs = {k: pool.submit(_safe_call, k, fn, *args) for k, (fn, args) in tasks.items()}
        for k, fut in futs.items():
            val, err = fut.result()
            results[k] = val
            if err and k in ("stats", "sleep", "bb", "hr"):
                warnings.append(err)

    stats = results.get("stats") or {}
    sleep_raw = results.get("sleep") or {}
    bb_raw = results.get("bb")
    hr_raw = results.get("hr") or {}
    hrv_raw = results.get("hrv") or {}
    hs_raw = results.get("hs") if isinstance(results.get("hs"), dict) else {}
    readiness_raw = results.get("morning_readiness") if isinstance(results.get("morning_readiness"), dict) else {}
    live_rd_list = results.get("live_readiness") if isinstance(results.get("live_readiness"), list) else []
    live_rd = live_rd_list[0] if live_rd_list and isinstance(live_rd_list[0], dict) else readiness_raw
    recent_acts_raw = results.get("recent_acts") if isinstance(results.get("recent_acts"), list) else []
    weigh_raw = results.get("weigh_ins") if isinstance(results.get("weigh_ins"), dict) else {}
    fit_age_raw = results.get("fit_age") if isinstance(results.get("fit_age"), dict) else {}
    train_status_raw = results.get("train_status") if isinstance(results.get("train_status"), dict) else {}
    race_raw = results.get("race_preds") if isinstance(results.get("race_preds"), dict) else {}
    naps_raw = results.get("naps") if isinstance(results.get("naps"), list) else []
    hydration_raw = results.get("hydration") if isinstance(results.get("hydration"), dict) else {}

    # Enrich top 5 recent workouts with HR zones + strength sets (cached on disk)
    parsed_recent: list[dict[str, Any]] = []
    for idx, act in enumerate(recent_acts_raw[:8]):
        if not isinstance(act, dict):
            continue
        act_id = str(act.get("activityId") or "")
        t_key = str((act.get("activityType") or {}).get("typeKey") or "").lower()
        enrich = _fetch_activity_enrichment(client, act_id, t_key) if idx < 5 else {}
        parsed_recent.append(_parse_workout(act, enrich))

    today_workouts = [w for w in parsed_recent if w.get("date") == target_date]
    if not today_workouts:
        day_acts_raw, _ = _safe_call("day_activities", client.get_activities_by_date, target_date, target_date)
        if isinstance(day_acts_raw, list) and day_acts_raw:
            for act in day_acts_raw:
                if isinstance(act, dict):
                    act_id = str(act.get("activityId") or "")
                    t_key = str((act.get("activityType") or {}).get("typeKey") or "").lower()
                    today_workouts.append(_parse_workout(act, _fetch_activity_enrichment(client, act_id, t_key)))

    # Fetch active running shoes / gear
    gear_items: list[dict[str, Any]] = []
    user_pk = stats.get("userProfileId") or (sleep_raw.get("dailySleepDTO") or {}).get("userProfilePK")
    if user_pk:
        gears_raw, _ = _safe_call("gear", client.get_gear, user_pk)
        if isinstance(gears_raw, list):
            for g in gears_raw:
                if not isinstance(g, dict) or g.get("gearStatusName") != "active":
                    continue
                g_uuid = g.get("uuid")
                g_stats, _ = _safe_call("gear_stats", client.get_gear_stats, g_uuid) if g_uuid else (None, None)
                g_stats = g_stats if isinstance(g_stats, dict) else {}
                cur_m = float(g_stats.get("totalDistance") or 0)
                max_m = float(g.get("maximumMeters") or 0)
                cur_km = round(cur_m / 1000.0, 1)
                max_km = round(max_m / 1000.0, 0) if max_m > 0 else None
                gear_items.append(
                    {
                        "uuid": g_uuid,
                        "name": g.get("displayName") or g.get("customMakeModel") or g.get("gearModelName") or "运动装备",
                        "type": g.get("gearTypeName") or "Shoes",
                        "distance_km": cur_km,
                        "max_km": max_km,
                        "percent_used": min(100, round((cur_km / max_km) * 100)) if max_km else None,
                        "activities_count": g_stats.get("totalActivities") or 0,
                    }
                )

    # Prefer v2 gear metadata, including uploaded images and equipment categories.
    from gear_service import fetch_gear
    current_gear, _ = _safe_call("gear_v2", fetch_gear, client)
    if isinstance(current_gear, list):
        gear_items = current_gear

    # --- 1. Parse Sleep & Naps ---
    sleep_dto = sleep_raw.get("dailySleepDTO") or {}
    sleep_seconds = sleep_dto.get("sleepTimeSeconds")
    sleep_scores = sleep_dto.get("sleepScores") or {}
    overall_sleep_score = (sleep_scores.get("overall") or {}).get("value")
    sleep_qualifier = (sleep_scores.get("overall") or {}).get("qualifierKey")

    sleep_start_clock = _ms_to_clock_cn(sleep_dto.get("sleepStartTimestampLocal"), is_gmt=False) or _ms_to_clock_cn(
        sleep_dto.get("sleepStartTimestampGMT"), is_gmt=True
    )
    wake_clock = _ms_to_clock_cn(sleep_dto.get("sleepEndTimestampLocal"), is_gmt=False) or _ms_to_clock_cn(
        sleep_dto.get("sleepEndTimestampGMT"), is_gmt=True
    )

    nap_sec_from_dto = int(sleep_dto.get("napTimeSeconds") or 0)
    parsed_naps = []
    for n in naps_raw:
        if isinstance(n, dict):
            n_sec = int(n.get("napTimeSec") or n.get("durationInSeconds") or 0)
            parsed_naps.append(
                {
                    "duration_minutes": max(1, round(n_sec / 60)) if n_sec else 0,
                    "start_time": str(n.get("napStartTimestampLocal") or "")[11:16],
                }
            )
    total_nap_mins = round(nap_sec_from_dto / 60) if nap_sec_from_dto > 0 else sum(x["duration_minutes"] for x in parsed_naps)

    sleep_summary = {
        "duration_seconds": sleep_seconds,
        "duration_text": _format_duration_cn(sleep_seconds),
        "sleep_start": sleep_start_clock,
        "wake_time": wake_clock,
        "score": overall_sleep_score,
        "qualifier": sleep_qualifier,
        "deep_seconds": sleep_dto.get("deepSleepSeconds"),
        "light_seconds": sleep_dto.get("lightSleepSeconds"),
        "rem_seconds": sleep_dto.get("remSleepSeconds"),
        "awake_seconds": sleep_dto.get("awakeSleepSeconds"),
        "nap_minutes": total_nap_mins,
        "naps": parsed_naps,
    }

    # --- 2. Parse Body Battery & Stress ---
    bb_entry = bb_raw[0] if isinstance(bb_raw, list) and bb_raw else (bb_raw if isinstance(bb_raw, dict) else {})
    bb_points: list[dict[str, Any]] = []
    raw_bb_array = bb_entry.get("bodyBatteryValuesArray") or []
    for item in raw_bb_array:
        if isinstance(item, list) and len(item) >= 2:
            ts = item[0]
            val = item[2] if len(item) >= 3 and isinstance(item[1], str) else item[1]
            if isinstance(val, (int, float)):
                bb_points.append({"time": _ms_to_clock_cn(ts, is_gmt=True), "value": int(val)})

    latest_bb = stats.get("bodyBatteryMostRecentValue")
    if latest_bb is None and bb_points:
        latest_bb = bb_points[-1]["value"]

    step = max(1, len(bb_points) // 12) if bb_points else 1
    bb_sparkline = [p["value"] for p in bb_points[::step]][:12]

    avg_stress = stats.get("averageStressLevel")
    if isinstance(avg_stress, (int, float)) and avg_stress < 0:
        avg_stress = None

    body_battery_summary = {
        "current": latest_bb,
        "highest": stats.get("bodyBatteryHighestValue"),
        "lowest": stats.get("bodyBatteryLowestValue"),
        "charged": stats.get("bodyBatteryChargedValue") or bb_entry.get("charged"),
        "drained": stats.get("bodyBatteryDrainedValue") or bb_entry.get("drained"),
        "average_stress": avg_stress,
        "max_stress": stats.get("maxStressLevel"),
        "sparkline": bb_sparkline,
    }

    # --- 3. Parse Heart Rate & HRV ---
    latest_hr = None
    latest_hr_at = None
    hr_values = hr_raw.get("heartRateValues") or []
    for pair in reversed(hr_values):
        if isinstance(pair, list) and len(pair) >= 2 and pair[1] is not None and pair[1] > 0:
            latest_hr_at = datetime.fromtimestamp(float(pair[0]) / 1000, CN_TZ).isoformat() if pair[0] else None
            latest_hr = int(pair[1])
            break

    hrv_summary_dto = hrv_raw.get("hrvSummary") or {}
    hrv_status_map = {
        "BALANCED": "均衡",
        "UNBALANCED": "不均衡",
        "LOW": "偏低",
        "POOR": "不佳",
        "NONE": "暂无",
    }
    raw_hrv_status = hrv_summary_dto.get("status")

    heart_summary = {
        "resting_hr": stats.get("restingHeartRate") or hr_raw.get("restingHeartRate"),
        "latest_hr": latest_hr,
        "latest_hr_at": latest_hr_at,
        "min_hr": stats.get("minHeartRate") or hr_raw.get("minHeartRate"),
        "max_hr": stats.get("maxHeartRate") or hr_raw.get("maxHeartRate"),
        "abnormal_hr_alerts": stats.get("abnormalHeartRateAlertsCount") or 0,
        "hrv_last_night_avg": hrv_summary_dto.get("lastNightAvg"),
        "hrv_weekly_avg": hrv_summary_dto.get("weeklyAvg"),
        "hrv_status": hrv_status_map.get(raw_hrv_status, raw_hrv_status),
    }

    # --- 4. Parse Activity ---
    activity_summary = {
        "steps": stats.get("totalSteps"),
        "step_goal": stats.get("dailyStepGoal"),
        "distance_meters": stats.get("totalDistanceMeters"),
        "active_kcal": stats.get("activeKilocalories"),
        "total_kcal": stats.get("totalKilocalories"),
        "moderate_intensity_minutes": stats.get("moderateIntensityMinutes"),
        "vigorous_intensity_minutes": stats.get("vigorousIntensityMinutes"),
        "sedentary_hours": round(float(stats["sedentarySeconds"]) / 3600.0, 1) if stats.get("sedentarySeconds") else None,
    }

    # --- 5. Parse Overnight Health Status ---
    metric_meta = {
        "HRV": ("夜间 HRV", "ms", 0),
        "HR": ("睡眠心率", "bpm", 0),
        "RESPIRATION": ("呼吸频率", "次/分", 1),
        "SKIN_TEMP_C": ("皮肤温度", "°C", 1),
        "SPO2": ("夜间血氧", "%", 0),
    }
    status_cn_map = {
        "IN_RANGE": "在范围内",
        "BELOW": "低于基线",
        "ABOVE": "高于基线",
        "UNKNOWN": "未开启",
    }

    parsed_metrics: list[dict[str, Any]] = []
    monitored_count = 0
    in_range_count = 0
    outliers_count = 0

    raw_hs_metrics = hs_raw.get("metrics") or []
    metric_by_type = {m.get("type"): m for m in raw_hs_metrics if isinstance(m, dict)}

    for m_type in ("HRV", "HR", "RESPIRATION", "SKIN_TEMP_C", "SPO2"):
        m_obj = metric_by_type.get(m_type)
        if not m_obj:
            continue
        label, unit, decimals = metric_meta[m_type]
        val = m_obj.get("value")
        low = m_obj.get("baselineLowerLimit")
        high = m_obj.get("baselineUpperLimit")
        st = m_obj.get("status") or "UNKNOWN"

        def _fmt_num(n: Any, dec: int = decimals, signed: bool = (m_type == "SKIN_TEMP_C")) -> str:
            if n is None:
                return "--"
            if dec == 0:
                iv = int(round(float(n)))
                return f"{iv:+d}" if signed else f"{iv}"
            fv = round(float(n), dec)
            return f"{fv:+.1f}" if signed else f"{fv:.1f}"

        val_text = f"{_fmt_num(val)} {unit}".strip() if val is not None else "未监测"
        base_text = (
            f"{_fmt_num(low)}~{_fmt_num(high)}{unit}"
            if low is not None and high is not None
            else "--"
        )

        is_outlier = st in ("BELOW", "ABOVE")
        if st != "UNKNOWN" and val is not None:
            monitored_count += 1
            if st == "IN_RANGE":
                in_range_count += 1
            elif is_outlier:
                outliers_count += 1

        parsed_metrics.append(
            {
                "type": m_type,
                "label": label,
                "unit": unit,
                "value": val,
                "value_text": val_text,
                "baseline_low": low,
                "baseline_high": high,
                "baseline_text": base_text,
                "status": st,
                "status_text": status_cn_map.get(st, st),
                "is_outlier": is_outlier,
            }
        )

    next_sleep_need = (sleep_dto.get("nextSleepNeed") or {}).get("actual")
    readiness_level_map = {
        "PRIME": "巅峰",
        "HIGH": "高",
        "MODERATE": "适中",
        "LOW": "偏低",
        "POOR": "不足",
    }
    r_level = readiness_raw.get("level")

    overnight_status = {
        "monitored_count": monitored_count,
        "in_range_count": in_range_count,
        "outliers_count": outliers_count,
        "all_in_range": (monitored_count > 0 and outliers_count == 0),
        "readiness_score": readiness_raw.get("score"),
        "readiness_level_text": readiness_level_map.get(r_level, r_level),
        "sleep_bb_change": sleep_raw.get("bodyBatteryChange"),
        "tonight_sleep_need_text": _format_duration_cn(next_sleep_need * 60) if next_sleep_need else None,
        "metrics": parsed_metrics,
    }

    # --- 6. Body Composition & TDEE ---
    weight_summaries = weigh_raw.get("dailyWeightSummaries") or []
    latest_weight_kg = None
    latest_weight_date = None
    latest_bmi = None
    if weight_summaries:
        sorted_ws = sorted(weight_summaries, key=lambda x: x.get("summaryDate") or "", reverse=True)
        lw = sorted_ws[0].get("latestWeight") or {}
        if lw.get("weight"):
            latest_weight_kg = round(float(lw["weight"]) / 1000.0, 2)
            latest_weight_date = lw.get("calendarDate") or sorted_ws[0].get("summaryDate")
        if lw.get("bmi"):
            latest_bmi = round(float(lw["bmi"]), 1)

    bmi_comp = ((fit_age_raw.get("components") or {}).get("bmi") or {})
    if latest_bmi is None and bmi_comp.get("value"):
        latest_bmi = round(float(bmi_comp["value"]), 1)

    vo2_generic = ((train_status_raw.get("mostRecentVO2Max") or {}).get("generic") or {})
    vo2_val = vo2_generic.get("vo2MaxPreciseValue") or vo2_generic.get("vo2MaxValue")

    bmr_kcal = int(round(float(stats["bmrKilocalories"]))) if stats.get("bmrKilocalories") else None
    active_kcal = int(round(float(stats["activeKilocalories"]))) if stats.get("activeKilocalories") else 0
    total_kcal = int(round(float(stats["totalKilocalories"]))) if stats.get("totalKilocalories") else None

    body_summary = {
        "weight_kg": latest_weight_kg,
        "weight_date": latest_weight_date,
        "bmi": latest_bmi,
        "target_bmi": round(float(bmi_comp["targetValue"]), 1) if bmi_comp.get("targetValue") else None,
        "fitness_age": int(round(float(fit_age_raw["fitnessAge"]))) if fit_age_raw.get("fitnessAge") else None,
        "chronological_age": fit_age_raw.get("chronologicalAge"),
        "vo2max": round(float(vo2_val), 1) if vo2_val else None,
        "bmr_kcal": bmr_kcal,
        "active_kcal": active_kcal,
        "total_kcal": total_kcal,
        "fat_loss_intake_target_kcal": max(1200, total_kcal - 500) if total_kcal else None,
        "sedentary_hours": activity_summary["sedentary_hours"],
    }

    # --- 7. Recovery, Race Predictions, Hydration & Gear ---
    rec_mins = live_rd.get("recoveryTime")
    recovery_hours = round(float(rec_mins) / 60.0, 1) if rec_mins is not None and float(rec_mins) > 12 else (
        float(rec_mins) if rec_mins is not None else None
    )
    acwr_fb_map = {
        "VERY_GOOD": "负荷极佳",
        "GOOD": "负荷良好",
        "MODERATE": "负荷适中",
        "HIGH": "负荷偏高",
        "LOW": "负荷偏低",
    }

    training_recovery = {
        "live_readiness_score": live_rd.get("score"),
        "live_readiness_level": readiness_level_map.get(live_rd.get("level"), live_rd.get("level")),
        "recovery_hours": recovery_hours,
        "acute_load": live_rd.get("acuteLoad") or readiness_raw.get("acuteLoad"),
        "load_feedback": acwr_fb_map.get(live_rd.get("acwrFactorFeedback"), live_rd.get("acwrFactorFeedback")),
    }

    race_predictions = {
        "time_5k": _format_race_clock(race_raw.get("time5K")),
        "time_10k": _format_race_clock(race_raw.get("time10K")),
        "time_half": _format_race_clock(race_raw.get("timeHalfMarathon")),
        "time_full": _format_race_clock(race_raw.get("timeMarathon")),
    }

    hydration_summary = {
        "intake_ml": int(round(float(hydration_raw.get("valueInML") or 0))),
        "goal_ml": int(round(float(hydration_raw["goalInML"]))) if hydration_raw.get("goalInML") else 2500,
        "sweat_loss_ml": int(round(float(hydration_raw["sweatLossInML"]))) if hydration_raw.get("sweatLossInML") else 0,
    }

    return {
        "date": target_date,
        "fetched_at": datetime.now(CN_TZ).strftime("%Y-%m-%d %H:%M:%S"),
        "display_name": getattr(client, "display_name", None),
        "full_name": client.get_full_name() if hasattr(client, "get_full_name") else None,
        "sleep": sleep_summary,
        "body_battery": body_battery_summary,
        "heart": heart_summary,
        "activity": activity_summary,
        "overnight_status": overnight_status,
        "body": body_summary,
        "training_recovery": training_recovery,
        "race_predictions": race_predictions,
        "hydration": hydration_summary,
        "gear": gear_items,
        "today_workouts": today_workouts,
        "recent_workouts": parsed_recent[:8],
        "warnings": warnings,
    }


_COMPACT_ACT_KEYS = (
    "activityId",
    "activityName",
    "activityType",
    "startTimeLocal",
    "distance",
    "duration",
    "movingDuration",
    "calories",
    "averageHR",
    "maxHR",
    "aerobicTrainingEffect",
    "activityTrainingLoad",
    "vO2MaxValue",
    "locationName",
    "startLatitude",
    "startLongitude",
    "endLatitude",
    "endLongitude",
    "ownerFullName",
    "elevationGain",
)


def _compact_act(raw: dict[str, Any]) -> dict[str, Any]:
    return {k: raw.get(k) for k in _COMPACT_ACT_KEYS if k in raw}


def _sync_all_activities_cached(client: Garmin, force_refresh: bool = False) -> list[dict[str, Any]]:
    """Incrementally sync and cache all historical Garmin activities on disk."""
    ALL_ACTS_CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
    cached_list: list[dict[str, Any]] = []
    updated_at = 0.0

    if ALL_ACTS_CACHE_FILE.exists():
        try:
            payload = json.loads(ALL_ACTS_CACHE_FILE.read_text(encoding="utf-8"))
            cached_list = payload.get("activities") or []
            updated_at = float(payload.get("updated_at") or 0.0)
        except Exception:
            cached_list = []

    if cached_list and not force_refresh and (time.time() - updated_at < 600):
        return cached_list

    by_id: dict[str, dict[str, Any]] = {}
    for item in cached_list:
        aid = str(item.get("activityId") or "")
        if aid:
            by_id[aid] = item

    if not by_id:
        # Initial full backfill across entire Garmin history
        offset = 0
        page_size = 100
        while offset < 4000:
            batch, err = _safe_call("all_activities_init", client.get_activities, offset, page_size)
            if err or not isinstance(batch, list):
                raise RuntimeError("佳明运动记录读取失败，请稍后重试")
            if not batch:
                break
            for raw in batch:
                if isinstance(raw, dict) and raw.get("activityId"):
                    by_id[str(raw["activityId"])] = _compact_act(raw)
            if len(batch) < page_size:
                break
            offset += page_size
    else:
        # Incremental sync: fetch newest pages until overlapping with known history
        offset = 0
        page_size = 50
        while offset < 500:
            batch, err = _safe_call("all_activities_inc", client.get_activities, offset, page_size)
            if err or not isinstance(batch, list):
                raise RuntimeError("佳明运动记录读取失败，请稍后重试")
            if not batch:
                break
            new_in_page = 0
            for raw in batch:
                if not isinstance(raw, dict) or not raw.get("activityId"):
                    continue
                aid = str(raw["activityId"])
                if aid not in by_id:
                    new_in_page += 1
                # Always refresh recent records so renamed activities (e.g. Marathon titles) update
                by_id[aid] = _compact_act(raw)
            if new_in_page < len(batch) or len(batch) < page_size:
                break
            offset += page_size

    merged = sorted(
        by_id.values(),
        key=lambda x: str(x.get("startTimeLocal") or ""),
        reverse=True,
    )
    try:
        ALL_ACTS_CACHE_FILE.write_text(
            json.dumps({"updated_at": time.time(), "activities": merged}, ensure_ascii=False),
            encoding="utf-8",
        )
    except Exception:
        pass
    return merged


_HK_NAMES = {
    "香港",
    "香港特別行政區",
    "香港特别行政区",
    "九龍",
    "九龙",
    "香港島",
    "香港岛",
    "Hong Kong",
    "中西區",
    "灣仔區",
    "東區",
    "南區",
    "油尖旺區",
    "深水埗區",
    "九龍城區",
    "黃大仙區",
    "觀塘區",
    "葵青區",
    "荃灣區",
    "沙田區",
    "大埔區",
    "西貢區",
    "離島區",
}

_HK_BORDER_DISTRICTS = {"新界", "元朗區", "元朗", "北區", "北区", "屯門區", "屯門", "屯门"}
_MACAU_NAMES = {"澳門", "澳门", "澳門特別行政區", "澳门特别行政区", "Macau", "Macao", "嘉模堂區", "花地瑪堂區", "大堂區", "聖安多尼堂區", "風順堂區", "路氹填海區"}

_CITY_COORDS_FALLBACK = [
    ("深圳市", 22.5431, 114.0579, 0.48),
    ("广州市", 23.1291, 113.2644, 0.55),
    ("东莞市", 23.0207, 113.7518, 0.38),
    ("佛山市", 23.0215, 113.1214, 0.42),
    ("肇庆市", 23.0472, 112.4651, 0.55),
    ("珠海市", 22.2710, 113.5767, 0.35),
    ("惠州市", 23.1115, 114.4162, 0.50),
    ("中山市", 22.5176, 113.3928, 0.32),
    ("衢州市", 28.9701, 118.8595, 0.65),
    ("湖州市", 30.8943, 120.0868, 0.55),
    ("杭州市", 30.2741, 120.1551, 0.60),
    ("上海市", 31.2304, 121.4737, 0.60),
    ("北京市", 39.9042, 116.4074, 0.65),
    ("成都市", 30.5728, 104.0668, 0.60),
    ("武汉市", 30.5928, 114.3055, 0.60),
    ("南京市", 32.0603, 118.7969, 0.55),
    ("苏州市", 31.2990, 120.5853, 0.50),
    ("厦门市", 24.4798, 118.0894, 0.38),
    ("长沙市", 28.2282, 112.9388, 0.55),
]


def _resolve_run_city(act: dict[str, Any]) -> tuple[str | None, str | None, float | None, float | None]:
    """Return (city_name, country_name, wgs_lat, wgs_lon) for an outdoor GPS run."""
    lat_raw = act.get("startLatitude")
    lon_raw = act.get("startLongitude")
    if lat_raw is None or lon_raw is None:
        return None, None, None, None
    try:
        lat = float(lat_raw)
        lon = float(lon_raw)
    except (TypeError, ValueError):
        return None, None, None, None

    if abs(lat) < 0.1 and abs(lon) < 0.1:
        return None, None, None, None

    # Country detection
    if 73.5 <= lon <= 135.1 and 18.0 <= lat <= 53.6:
        country = "中国"
    elif 129.0 <= lon <= 146.0 and 24.0 <= lat <= 46.0:
        country = "日本"
    elif 103.5 <= lon <= 104.1 and 1.15 <= lat <= 1.50:
        country = "新加坡"
    elif 126.0 <= lon <= 130.0 and 33.0 <= lat <= 39.0:
        country = "韩国"
    else:
        country = "海外"

    raw_loc = str(act.get("locationName") or "").strip()
    act_name = str(act.get("activityName") or "").strip()

    if raw_loc in _MACAU_NAMES:
        return "澳门", "中国", lat, lon

    if raw_loc in _HK_BORDER_DISTRICTS:
        # Shenzhen Bay / Shekou border runs sometimes get tagged New Territories while activityName is 深圳市
        if "深圳市" in act_name or (lat >= 22.495 and 113.88 <= lon <= 114.07):
            return "深圳市", "中国", lat, lon
        return "香港", "中国", lat, lon

    if raw_loc in _HK_NAMES:
        return "香港", "中国", lat, lon

    city_prefix_match = re.match(r"^([\u4e00-\u9fa5]{2,5}市)", act_name)
    if city_prefix_match and (not raw_loc or raw_loc.endswith(("区", "县", "區", "縣"))):
        return city_prefix_match.group(1), country, lat, lon

    if raw_loc.endswith("市") and len(raw_loc) >= 3:
        return raw_loc, country, lat, lon

    # Nearest prefecture city fallback when locationName is missing or district-level
    best_city = None
    best_dist = 999.0
    for c_name, c_lat, c_lon, radius_deg in _CITY_COORDS_FALLBACK:
        d = math.hypot(lat - c_lat, lon - c_lon)
        if d <= radius_deg and d < best_dist:
            best_dist = d
            best_city = c_name
    if best_city:
        return best_city, country, lat, lon

    if raw_loc:
        return raw_loc, country, lat, lon

    if city_prefix_match:
        return city_prefix_match.group(1), country, lat, lon

    return "未知城市", country, lat, lon


def _matches_sport(type_key: str, sport: str) -> bool:
    if sport == "cycling":
        return "cycling" in type_key or "biking" in type_key or type_key == "virtual_ride"
    return "run" in type_key


@serialized_cache
def fetch_running_hub(client: Garmin, force_refresh: bool = False, sport: str = "running") -> dict[str, Any]:
    """Aggregate lifetime, weekly, monthly running stats and unlocked city footprint diary."""
    all_acts = _sync_all_activities_cached(client, force_refresh=force_refresh)
    today = datetime.now(CN_TZ).date()
    cur_month_key = today.strftime("%Y-%m")

    # Monday..Sunday of current week
    week_start = today - timedelta(days=today.weekday())
    week_end = week_start + timedelta(days=6)
    week_labels = ["一", "二", "三", "四", "五", "六", "日"]
    week_days_map: dict[str, dict[str, Any]] = {}
    for i in range(7):
        d_obj = week_start + timedelta(days=i)
        d_str = d_obj.isoformat()
        week_days_map[d_str] = {
            "label": week_labels[i],
            "date": d_str,
            "km": 0.0,
            "runs_count": 0,
            "is_today": d_obj == today,
        }

    runner_name = ""
    for a in all_acts[:10]:
        if a.get("ownerFullName"):
            runner_name = str(a["ownerFullName"]).strip()
            break
    if not runner_name and hasattr(client, "get_full_name"):
        runner_name = str(client.get_full_name() or "").strip()
    if not runner_name:
        runner_name = "跑者"

    total_dist_m = 0.0
    total_dur_s = 0.0
    total_runs = 0
    gps_runs_count = 0
    years_seen: set[int] = set()

    months_bucket: dict[str, dict[str, Any]] = {}
    cities_bucket: dict[str, dict[str, Any]] = {}

    def _ensure_month(m_key: str) -> dict[str, Any]:
        if m_key not in months_bucket:
            yr, mo = map(int, m_key.split("-"))
            first_wd, days_cnt = calendar.monthrange(yr, mo)
            months_bucket[m_key] = {
                "month": m_key,
                "year": yr,
                "month_num": mo,
                "first_weekday": first_wd,  # 0 = Mon .. 6 = Sun
                "days_in_month": days_cnt,
                "dist_m": 0.0,
                "dur_s": 0.0,
                "calories": 0.0,
                "longest_km": 0.0,
                "daily_map": {},
                "runs": [],
            }
        return months_bucket[m_key]

    _ensure_month(cur_month_key)

    for act in all_acts:
        t_key = str((act.get("activityType") or {}).get("typeKey") or "").lower()
        if not _matches_sport(t_key, sport):
            continue

        start_local = str(act.get("startTimeLocal") or "")
        if len(start_local) < 10:
            continue
        date_str = start_local[:10]
        month_key = start_local[:7]
        try:
            yr_int = int(date_str[:4])
            day_int = int(date_str[8:10])
        except ValueError:
            continue

        dist_m = float(act.get("distance") or 0.0)
        dur_s = float(act.get("duration") or 0.0)
        if dist_m < 50 and dur_s < 30:
            continue

        dist_km = round(dist_m / 1000.0, 2)
        total_dist_m += dist_m
        total_dur_s += dur_s
        total_runs += 1
        years_seen.add(yr_int)

        city_name, country_name, wgs_lat, wgs_lon = _resolve_run_city(act)

        parsed = _parse_workout(act)
        parsed["city"] = city_name
        parsed["distance_km"] = dist_km

        # Weekly aggregation
        if date_str in week_days_map:
            week_days_map[date_str]["km"] = round(week_days_map[date_str]["km"] + dist_km, 2)
            week_days_map[date_str]["runs_count"] += 1

        # Monthly aggregation
        mb = _ensure_month(month_key)
        mb["dist_m"] += dist_m
        mb["dur_s"] += dur_s
        mb["calories"] += float(act.get("calories") or 0.0)
        if dist_km > mb["longest_km"]:
            mb["longest_km"] = dist_km
        day_key = str(day_int)
        prev_day = mb["daily_map"].get(day_key) or {"km": 0.0, "count": 0}
        mb["daily_map"][day_key] = {
            "km": round(prev_day["km"] + dist_km, 2),
            "count": prev_day["count"] + 1,
        }
        mb["runs"].append(parsed)

        # City Footprint aggregation (outdoor GPS runs)
        if city_name and wgs_lat is not None and wgs_lon is not None:
            gps_runs_count += 1
            if city_name not in cities_bucket:
                cities_bucket[city_name] = {
                    "city": city_name,
                    "country": country_name or "中国",
                    "runs_count": 0,
                    "dist_m": 0.0,
                    "longest_km": 0.0,
                    "first_date": date_str,
                    "latest_date": date_str,
                    "lat_sum": 0.0,
                    "lon_sum": 0.0,
                    "runs": [],
                }
            cb = cities_bucket[city_name]
            cb["runs_count"] += 1
            cb["dist_m"] += dist_m
            if dist_km > cb["longest_km"]:
                cb["longest_km"] = dist_km
            if date_str < cb["first_date"]:
                cb["first_date"] = date_str
            if date_str > cb["latest_date"]:
                cb["latest_date"] = date_str
            cb["lat_sum"] += wgs_lat
            cb["lon_sum"] += wgs_lon
            cb["runs"].append(parsed)

    # Format months list (newest first)
    months_out: list[dict[str, Any]] = []
    for m_key in sorted(months_bucket.keys(), reverse=True):
        mb = months_bucket[m_key]
        m_km = round(mb["dist_m"] / 1000.0, 1)
        m_sec = mb["dur_s"]
        avg_pace_s = int(round(m_sec / (mb["dist_m"] / 1000.0))) if mb["dist_m"] >= 200 else None
        months_out.append(
            {
                "month": mb["month"],
                "year": mb["year"],
                "month_num": mb["month_num"],
                "first_weekday": mb["first_weekday"],
                "days_in_month": mb["days_in_month"],
                "total_km": m_km,
                "runs_count": len(mb["runs"]),
                "active_days": len(mb["daily_map"]),
                "total_hours": round(m_sec / 3600.0, 1),
                "duration_text": _format_duration_cn(m_sec) or "0分钟",
                "avg_speed": round(mb["dist_m"] * 3.6 / m_sec, 1) if m_sec else 0,
                "avg_pace": f"{_pace_sec_to_str(avg_pace_s)}/km" if avg_pace_s else "--",
                "total_calories": int(round(mb["calories"])),
                "longest_km": round(mb["longest_km"], 2),
                "daily_map": mb["daily_map"],
                "runs": mb["runs"],
            }
        )

    # Format cities list (sorted by latest unlocked/visited date desc, then km desc)
    cities_out: list[dict[str, Any]] = []
    countries_set: set[str] = set()
    for cb in sorted(
        cities_bucket.values(),
        key=lambda c: (c["latest_date"], c["dist_m"]),
        reverse=True,
    ):
        cnt = max(1, cb["runs_count"])
        avg_wgs_lat = cb["lat_sum"] / cnt
        avg_wgs_lon = cb["lon_sum"] / cnt
        gcj_lat, gcj_lon = wgs84_to_gcj02(avg_wgs_lat, avg_wgs_lon)
        countries_set.add(cb["country"])

        # Highlight notable runs (longest race/run + recent runs, up to 8)
        all_city_runs = cb["runs"]
        longest_sorted = sorted(all_city_runs, key=lambda r: r.get("distance_km") or 0, reverse=True)[:2]
        featured_ids: set[str] = set()
        featured_runs: list[dict[str, Any]] = []
        for r in longest_sorted + all_city_runs[:8]:
            rid = str(r.get("id") or "")
            if rid and rid not in featured_ids:
                featured_ids.add(rid)
                featured_runs.append(r)
            if len(featured_runs) >= 8:
                break

        cities_out.append(
            {
                "city": cb["city"],
                "country": cb["country"],
                "runs_count": cb["runs_count"],
                "total_km": round(cb["dist_m"] / 1000.0, 1),
                "longest_km": round(cb["longest_km"], 2),
                "first_date": cb["first_date"],
                "latest_date": cb["latest_date"],
                "stamp_month": cb["latest_date"][:7],
                "latitude": gcj_lat,
                "longitude": gcj_lon,
                "raw_lat": round(avg_wgs_lat, 5),
                "run_ids": [r["id"] for r in all_city_runs if r.get("id")],
                "featured_runs": featured_runs,
            }
        )

    years_span = max(1, len(years_seen))
    base_city = (
        max(cities_out, key=lambda c: c["runs_count"])["city"] if cities_out else None
    )
    north_city = (
        max(cities_out, key=lambda c: c["raw_lat"])["city"] if cities_out else None
    )

    if len(cities_out) >= 2 and base_city and north_city:
        story_line_1 = f"{years_span}年里，你跑过了 {len(cities_out)} 座城市。"
        story_line_2 = f"点亮了 {gps_runs_count} 条路线，你从{base_city}出发，最北去了{north_city}。"
    elif len(cities_out) == 1:
        story_line_1 = f"{years_span}年里，你在{cities_out[0]['city']}留下了奔跑足迹。"
        story_line_2 = f"累计点亮 {gps_runs_count} 条户外路线，去解锁下一座新城市吧！"
    else:
        story_line_1 = "开启你的第一场户外路跑吧！"
        story_line_2 = "戴上佳明手表户外开跑，自动点亮跑过的每一座城市。"

    if sport == "cycling":
        story_line_1 = story_line_1.replace("跑过", "骑过").replace("奔跑", "骑行").replace("路跑", "骑行")
        story_line_2 = story_line_2.replace("开跑", "骑行").replace("跑过", "骑过")

    week_days_list = [week_days_map[(week_start + timedelta(days=i)).isoformat()] for i in range(7)]
    week_total_km = round(sum(d["km"] for d in week_days_list), 1)
    week_runs_cnt = sum(d["runs_count"] for d in week_days_list)

    return {
        "records": running_records(client, sport),
        "fetched_at": datetime.now(CN_TZ).strftime("%Y-%m-%d %H:%M:%S"),
        "profile": {
            "runner_name": runner_name,
            "total_km": round(total_dist_m / 1000.0, 1),
            "total_hours": round(total_dur_s / 3600.0, 1),
            "total_runs": total_runs,
            "gps_runs_count": gps_runs_count,
            "cities_count": len(cities_out),
            "countries_count": max(1, len(countries_set)) if cities_out else 0,
            "years_span": years_span,
        },
        "this_week": {
            "week_start": week_start.isoformat(),
            "week_end": week_end.isoformat(),
            "total_km": week_total_km,
            "runs_count": week_runs_cnt,
            "days": week_days_list,
        },
        "months": months_out,
        "footprint": {
            "headline": f"Hi, {runner_name}",
            "story_line_1": story_line_1,
            "story_line_2": story_line_2,
            "cities": cities_out,
        },
    }


@serialized_cache
def fetch_strength_hub(client: Garmin, force_refresh: bool = False) -> dict[str, Any]:
    activities = _sync_all_activities_cached(client, force_refresh=force_refresh)
    today = datetime.now(CN_TZ).date()
    week_start = today - timedelta(days=today.weekday())
    months = {today.strftime("%Y-%m"): []}
    weekly = []
    total_seconds = 0.0
    total_calories = 0.0
    for activity in activities:
        type_key = str((activity.get("activityType") or {}).get("typeKey") or "").lower()
        if "strength" not in type_key:
            continue
        start = str(activity.get("startTimeLocal") or "")
        try:
            day = date.fromisoformat(start[:10])
        except ValueError:
            continue
        seconds = float(activity.get("duration") or 0)
        calories = float(activity.get("calories") or 0)
        item = _parse_workout(activity)
        item["duration_seconds"] = seconds
        months.setdefault(start[:7], []).append(item)
        total_seconds += seconds
        total_calories += calories
        if week_start <= day <= today:
            weekly.append(item)
    from strength_analytics import enrich_strength
    all_workouts = [row for items in months.values() for row in items]
    records = enrich_strength(client, all_workouts, _translate_exercise_name)
    result = []
    for month, items in sorted(months.items(), reverse=True):
        items.sort(key=lambda row: (row["date"], row["start_time"]), reverse=True)
        seconds = sum(row["duration_seconds"] for row in items)
        result.append({"month":month, "count":len(items), "duration_text":_format_duration_cn(seconds) or "0分钟",
                       "calories":round(sum(row.get("calories") or 0 for row in items)), "workouts":items})
    return {"records":records, "sets_missing":sum(not row["sets_available"] for row in all_workouts),
            "week_days":[{"date":(week_start+timedelta(days=i)).isoformat(), "minutes":round(sum(row["duration_seconds"] for row in weekly if row["date"]==(week_start+timedelta(days=i)).isoformat())/60,1)} for i in range(7)],
            "count":sum(len(items) for items in months.values()), "total_hours":round(total_seconds/3600,1),
            "total_calories":round(total_calories), "week_count":len(weekly),
            "week_duration":_format_duration_cn(sum(row["duration_seconds"] for row in weekly)) or "0分钟",
            "months":result}


@serialized_cache
def fetch_activity_calendar(client: Garmin, month: str, refresh: bool = False) -> dict[str, Any]:
    datetime.strptime(month, "%Y-%m")
    activities = _sync_all_activities_cached(client, force_refresh=refresh)
    workouts = []
    strength = []
    for activity in activities:
        start = str(activity.get("startTimeLocal") or "")
        if start[:7] != month:
            continue
        item = _parse_workout(activity)
        item["duration_seconds"] = float(activity.get("duration") or 0)
        if "strength" in item["type_key"]:
            item["sport"] = "strength"
            strength.append(item)
        elif _matches_sport(item["type_key"], "running"):
            item["sport"] = "running"
        elif _matches_sport(item["type_key"], "cycling"):
            item["sport"] = "cycling"
        else:
            item["sport"] = "other"
        item["location"] = activity.get("locationName") or ""
        workouts.append(item)
    if strength:
        from strength_analytics import enrich_strength
        enrich_strength(client, strength, _translate_exercise_name)
    workouts.sort(key=lambda item:(item["date"],item["start_time"]))
    return {"month":month, "workouts":workouts}
