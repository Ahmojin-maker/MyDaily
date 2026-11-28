from __future__ import annotations

import json
import os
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
        "treadmill_running": "跑步机",
        "trail_running": "越野跑",
        "track_running": "场地跑",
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
    hr_values = hr_raw.get("heartRateValues") or []
    for pair in reversed(hr_values):
        if isinstance(pair, list) and len(pair) >= 2 and pair[1] is not None and pair[1] > 0:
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
