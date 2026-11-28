from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

from garmin_service import (
    BASE_DIR,
    ENV_PATH,
    GarminConnectAuthenticationError,
    GarminConnectConnectionError,
    GarminConnectTooManyRequestsError,
    create_garmin_client,
    fetch_daily_health,
)


def main() -> int:
    load_dotenv(ENV_PATH, override=True)
    email = (os.getenv("GARMIN_EMAIL") or "").strip()
    password = (os.getenv("GARMIN_PASSWORD") or "").strip()
    token_dir = BASE_DIR / ".garmin_tokens"
    has_saved_tokens = token_dir.exists() and any(token_dir.iterdir())

    if (not email or not password) and not has_saved_tokens:
        print("=" * 56)
        print("⚠️  尚未配置佳明账号信息！")
        print(f"请打开文件：{ENV_PATH}")
        print("填入你的佳明中国区账号（GARMIN_EMAIL）和密码（GARMIN_PASSWORD），然后重新运行。")
        print("=" * 56)
        return 1

    target_date = sys.argv[1] if len(sys.argv) > 1 else None
    print("🔄 正在连接佳明中国区服务器 (connect.garmin.cn) ...")

    try:
        client = create_garmin_client()
        print("✅ 登录成功！（登录凭证已安全缓存在本地 .garmin_tokens，下次无需重复登录）\n")
        data = fetch_daily_health(client, target_date=target_date)
    except GarminConnectAuthenticationError as exc:
        print(f"❌ 账号认证失败，请检查账号密码是否正确（中国区账号）：\n{exc}")
        return 2
    except GarminConnectTooManyRequestsError as exc:
        print(f"⏳ 请求过于频繁，佳明服务器暂时限流，请等几分钟再试：\n{exc}")
        return 3
    except GarminConnectConnectionError as exc:
        print(f"🌐 网络连接佳明服务器失败：\n{exc}")
        return 4

    out_file = BASE_DIR / "sample_today_garmin.json"
    out_file.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    sleep = data["sleep"]
    bb = data["body_battery"]
    heart = data["heart"]
    act = data["activity"]

    print("=" * 56)
    print(f"📊 MyDaily · 佳明健康看板数据测试 ({data['date']})")
    print("=" * 56)
    print(
        f"🛏️  睡眠：{sleep['duration_text'] or '今日暂未同步'} | "
        f"入睡 {sleep['sleep_start'] or '--:--'} → 起床 {sleep['wake_time'] or '--:--'} | "
        f"睡眠分数：{sleep['score'] or '--'}"
    )
    print(
        f"⚡ 身体电量：当前 {bb['current'] if bb['current'] is not None else '--'} "
        f"(充能 +{bb['charged'] or 0} / 消耗 -{bb['drained'] or 0}) | "
        f"平均压力：{bb['average_stress'] if bb['average_stress'] is not None else '--'}"
    )
    print(
        f"❤️  心率 & HRV：静息 {heart['resting_hr'] or '--'} bpm | "
        f"最新 {heart['latest_hr'] or '--'} bpm | "
        f"夜间 HRV：{heart['hrv_last_night_avg'] or '--'} ms ({heart['hrv_status'] or '暂无'})"
    )
    print(
        f"🚶 日常活动：{act['steps'] if act['steps'] is not None else '--'} 步 "
        f"(目标 {act['step_goal'] or '--'}) | "
        f"活动消耗：{act['active_kcal'] or 0} 千卡"
    )
    print("=" * 56)
    print(f"💾 完整结构化数据已保存至：{out_file}")
    if data["warnings"]:
        print("ℹ️  部分子接口提示：", "; ".join(data["warnings"]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
