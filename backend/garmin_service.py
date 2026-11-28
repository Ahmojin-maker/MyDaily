from __future__ import annotations

import os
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

CN_TZ = timezone(timedelta(hours=8))


def _format_duration_cn(seconds: int | float | None) -> str | None:
    if seconds is None or seconds <= 0:
        return None
    total_minutes = int(round(seconds / 60))
    hours, minutes = divmod(total_minutes, 60)
    if hours > 0:
        return f"{hours}小时{minutes:02d}分"
    return f"{minutes}分钟"


def _ms_to_clock_cn(ts_ms: int | float | None, is_gmt: bool = False) -> str | None:
    if not ts_ms:
        return None
    try:
        if is_gmt:
            dt = datetime.fromtimestamp(ts_ms / 1000, tz=timezone.utc).astimezone(CN_TZ)
        else:
            # Garmin sleepStartTimestampLocal is already shifted to local epoch ms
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

    # Seed tokenstore from GARMIN_TOKEN_JSON on stateless cloud containers (e.g. Render)
    # so cloud deploys reuse pre-authenticated OAuth tokens without hitting SSO CAPTCHA/MFA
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


def _parse_workout(act: dict[str, Any]) -> dict[str, Any]:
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
    }


def log_weight_to_garmin(client: Garmin, weight_kg: float) -> dict[str, Any]:
    res = client.add_weigh_in(weight=round(float(weight_kg), 2), unitKey="kg")
    return {"ok": True, "weight_kg": round(float(weight_kg), 2), "garmin_response": res}


def fetch_daily_health(client: Garmin, target_date: str | None = None) -> dict[str, Any]:
    """Fetch and normalize Garmin health metrics for the MyDaily Today Dashboard."""
    if not target_date:
        target_date = datetime.now(CN_TZ).date().isoformat()

    warnings: list[str] = []

    stats, err = _safe_call("daily_stats", client.get_stats, target_date)
    if err:
        warnings.append(err)
    stats = stats or {}

    sleep_raw, err = _safe_call("sleep", client.get_sleep_data, target_date)
    if err:
        warnings.append(err)
    sleep_raw = sleep_raw or {}

    bb_raw, err = _safe_call("body_battery", client.get_body_battery, target_date)
    if err:
        warnings.append(err)

    hr_raw, err = _safe_call("heart_rates", client.get_heart_rates, target_date)
    if err:
        warnings.append(err)
    hr_raw = hr_raw or {}

    hrv_raw, err = _safe_call("hrv", client.get_hrv_data, target_date)
    if err:
        warnings.append(err)
    hrv_raw = hrv_raw or {}

    hs_raw, err = _safe_call(
        "health_status",
        client.connectapi,
        f"/healthstatus-service/healthstatus/summary/{target_date}",
    )
    if err:
        warnings.append(err)
    hs_raw = hs_raw if isinstance(hs_raw, dict) else {}

    readiness_raw, _ = _safe_call("morning_readiness", client.get_morning_training_readiness, target_date)
    readiness_raw = readiness_raw if isinstance(readiness_raw, dict) else {}

    # Fetch recent workouts + target date workouts
    recent_acts_raw, _ = _safe_call("recent_activities", client.get_activities, 0, 10)
    recent_acts_raw = recent_acts_raw if isinstance(recent_acts_raw, list) else []
    parsed_recent = [_parse_workout(a) for a in recent_acts_raw if isinstance(a, dict)]
    today_workouts = [w for w in parsed_recent if w.get("date") == target_date]
    if not today_workouts:
        day_acts_raw, _ = _safe_call("day_activities", client.get_activities_by_date, target_date, target_date)
        if isinstance(day_acts_raw, list) and day_acts_raw:
            today_workouts = [_parse_workout(a) for a in day_acts_raw if isinstance(a, dict)]

    # Fetch weight (last 60 days) + fitness age + VO2Max
    start_60d = (date.fromisoformat(target_date) - timedelta(days=60)).isoformat()
    weigh_raw, _ = _safe_call("weigh_ins", client.get_weigh_ins, start_60d, target_date)
    weigh_raw = weigh_raw if isinstance(weigh_raw, dict) else {}
    fit_age_raw, _ = _safe_call("fitness_age", client.get_fitnessage_data, target_date)
    fit_age_raw = fit_age_raw if isinstance(fit_age_raw, dict) else {}
    train_status_raw, _ = _safe_call("training_status", client.get_training_status, target_date)
    train_status_raw = train_status_raw if isinstance(train_status_raw, dict) else {}

    # --- 1. Parse Sleep ---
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
    }

    # --- 2. Parse Body Battery & Stress ---
    bb_entry = bb_raw[0] if isinstance(bb_raw, list) and bb_raw else (bb_raw if isinstance(bb_raw, dict) else {})
    bb_points: list[dict[str, Any]] = []
    raw_bb_array = bb_entry.get("bodyBatteryValuesArray") or []
    for item in raw_bb_array:
        # Format can be [timestamp_ms, level] or [timestamp_ms, status, level, version]
        if isinstance(item, list) and len(item) >= 2:
            ts = item[0]
            val = item[2] if len(item) >= 3 and isinstance(item[1], str) else item[1]
            if isinstance(val, (int, float)):
                bb_points.append({"time": _ms_to_clock_cn(ts, is_gmt=True), "value": int(val)})

    latest_bb = stats.get("bodyBatteryMostRecentValue")
    if latest_bb is None and bb_points:
        latest_bb = bb_points[-1]["value"]

    # Downsample to ~12 bars for compact UI card chart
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
    }

    # --- 5. Parse Overnight Health Status (Garmin Morning Baseline Check) ---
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

    # --- 6. Parse Body Composition, TDEE Calories & VO2Max (For Fat Loss & Training) ---
    weight_summaries = weigh_raw.get("dailyWeightSummaries") or []
    latest_weight_kg = None
    latest_weight_date = None
    latest_bmi = None
    if weight_summaries:
        # Sort descending by summaryDate to grab most recent weigh-in
        sorted_ws = sorted(weight_summaries, key=lambda x: x.get("summaryDate") or "", reverse=True)
        lw = (sorted_ws[0].get("latestWeight") or {})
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
        "sedentary_hours": round(float(stats["sedentarySeconds"]) / 3600.0, 1) if stats.get("sedentarySeconds") else None,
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
        "today_workouts": today_workouts,
        "recent_workouts": parsed_recent[:8],
        "warnings": warnings,
        "_raw_preview_keys": {
            "stats_keys": list(stats.keys())[:30],
            "has_sleep": bool(sleep_dto),
            "bb_points_count": len(bb_points),
            "hr_points_count": len(hr_values),
            "has_hrv": bool(hrv_summary_dto),
        },
    }
