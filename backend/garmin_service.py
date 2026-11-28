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
        "warnings": warnings,
        "_raw_preview_keys": {
            "stats_keys": list(stats.keys())[:30],
            "has_sleep": bool(sleep_dto),
            "bb_points_count": len(bb_points),
            "hr_points_count": len(hr_values),
            "has_hrv": bool(hrv_summary_dto),
        },
    }
