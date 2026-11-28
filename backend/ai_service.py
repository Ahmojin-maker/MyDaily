from __future__ import annotations

import hashlib
import json
import os
from datetime import datetime
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"


def get_gemini_key() -> str:
    load_dotenv(ENV_PATH, override=True)
    return (os.getenv("GEMINI_API_KEY") or "").strip()


def get_gemini_model() -> str:
    load_dotenv(ENV_PATH, override=True)
    return (os.getenv("GEMINI_MODEL") or "gemini-3.8-flash").strip()


def build_fallback_brief(
    health: dict[str, Any] | None,
    events: list[dict[str, Any]],
    reminders: list[dict[str, Any]],
) -> dict[str, Any]:
    """Generate a smart rule-based daily brief when GEMINI_API_KEY is not set yet."""
    sleep = (health or {}).get("sleep") or {}
    bb = (health or {}).get("body_battery") or {}
    heart = (health or {}).get("heart") or {}

    bb_cur = bb.get("current")
    sleep_txt = sleep.get("duration_text") or "未同步睡眠"
    sleep_score = sleep.get("score")
    hrv_status = heart.get("hrv_status") or "正常"

    pending_reminders = [r for r in reminders if not r.get("completed")]
    event_count = len(events)
    todo_count = len(pending_reminders)

    if bb_cur is not None and bb_cur >= 70:
        headline = f"精力充沛（电量 {bb_cur}）· 适合攻坚重点任务"
        energy_hint = "身体恢复不错，建议趁上午精力高位优先处理最烧脑的事项。"
    elif bb_cur is not None and bb_cur <= 35:
        headline = f"电量偏低（剩余 {bb_cur}）· 建议控制节奏注意恢复"
        energy_hint = "今天消耗较大，非紧急待办可适当顺延，今晚尽量早点休息。"
    else:
        headline = f"状态平稳 · 今日 {event_count} 个日程 / {todo_count} 项待办"
        energy_hint = "按时间轴稳步推进即可，间隙记得起身活动放松。"

    score_part = f"（{sleep_score}分）" if sleep_score else ""
    hrv_part = f"，夜间 HRV {hrv_status}" if hrv_status and hrv_status != "暂无" else ""
    advice = f"昨晚睡眠 {sleep_txt}{score_part}{hrv_part}。{energy_hint}"

    top_parts: list[str] = []
    if events:
        first_ev = events[0].get("title", "日程")
        top_parts.append(f"关注日程「{first_ev}」" + (f"等 {event_count} 项安排" if event_count > 1 else ""))
    if pending_reminders:
        first_td = pending_reminders[0].get("title", "待办")
        top_parts.append(f"推进「{first_td}」" + (f"等 {todo_count} 项待办" if todo_count > 1 else ""))

    highlight_overview = "，".join(top_parts) if top_parts else "今日暂无紧迫日程与待办，适合自主安排或好好恢复精力"

    return {
        "source": "rule_engine",
        "headline": headline,
        "advice": advice,
        "highlight_overview": highlight_overview,
        "generated_at": datetime.now().strftime("%H:%M"),
    }


def generate_daily_brief(
    date_str: str,
    health: dict[str, Any] | None,
    events: list[dict[str, Any]],
    reminders: list[dict[str, Any]],
    cache_dir: Path,
    force: bool = False,
) -> dict[str, Any]:
    api_key = get_gemini_key()
    if not api_key:
        return build_fallback_brief(health, events, reminders)

    cache_dir.mkdir(parents=True, exist_ok=True)
    payload_for_hash = json.dumps(
        {
            "date": date_str,
            "bb": ((health or {}).get("body_battery") or {}).get("current"),
            "sleep": ((health or {}).get("sleep") or {}).get("duration_seconds"),
            "events": [(e.get("title"), e.get("start")) for e in events],
            "reminders": [(r.get("title"), r.get("completed")) for r in reminders],
        },
        ensure_ascii=False,
        sort_keys=True,
    )
    digest = hashlib.md5(payload_for_hash.encode("utf-8")).hexdigest()[:12]
    cache_file = cache_dir / f"brief_{date_str}_{digest}.json"

    if not force and cache_file.exists():
        try:
            return json.loads(cache_file.read_text(encoding="utf-8"))
        except Exception:
            pass

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        prompt = f"""你是一个贴心、克制、懂运动科学的私人日程与健康管家（MyDaily）。
请根据用户今日（{date_str}）的【佳明手表健康数据】、【苹果日历日程】和【苹果提醒事项待办】，生成简洁精炼的中文 JSON 总结：

【佳明健康数据（含睡眠期间指标是否在个人基线范围内 overnight_status）】：
{json.dumps({k: v for k, v in (health or {}).items() if k in ('sleep', 'body_battery', 'heart', 'activity', 'overnight_status')}, ensure_ascii=False)}

【苹果日历今日日程】：
{json.dumps(events, ensure_ascii=False)}

【苹果提醒事项今日待办】：
{json.dumps(reminders, ensure_ascii=False)}

请严格返回如下 JSON 字段：
- headline: 顶部深色胶囊标题（16字以内，点出当前身体状态与今日基调，如“电量偏低 · 下午留出恢复缓冲”）
- advice: 顶部胶囊副标题（45~75字，结合睡眠/身体电量/HRV与日程密度给出非常具体的行动或休息建议，语气自然像贴身助理）
- highlight_overview: 「今天的重点」模块下方的一句话总括（20~35字，把今日核心日程和待办串成一句顺畅的人话，若无日程待办则结合身体状态给出今日主题）
"""
        resp = client.models.generate_content(
            model=get_gemini_model(),
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.4,
            ),
        )
        parsed = json.loads(resp.text or "{}")
        result = {
            "source": "gemini",
            "headline": parsed.get("headline") or "今日状态管家已就绪",
            "advice": parsed.get("advice") or "",
            "highlight_overview": parsed.get("highlight_overview") or "",
            "generated_at": datetime.now().strftime("%H:%M"),
        }
        cache_file.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        return result
    except Exception as exc:
        fallback = build_fallback_brief(health, events, reminders)
        fallback["ai_error"] = str(exc)
        return fallback


def analyze_voice_memo(audio_bytes: bytes, mime_type: str = "audio/mp4") -> dict[str, Any]:
    """Use Google AI Studio (Gemini) multimodal audio capability to transcribe and extract todos."""
    api_key = get_gemini_key()
    if not api_key:
        return {
            "analyzed": False,
            "title": "语音速记（待配置 Gemini Key 自动转写）",
            "transcript": "在 backend/.env 中填入 GEMINI_API_KEY 后，录音将自动转成文字并提取苹果提醒事项。",
            "action_items": [],
        }

    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    prompt = """请仔细听这段用户的中文语音速记，并严格返回 JSON：
{
  "title": "用 8~16 个字概括这条语音的主题（类似日程卡片标题，如：下午沟通拍摄脚本与买猫粮）",
  "transcript": "准确、通顺地转写用户的语音内容（去掉口头禅嗯啊，保留原意）",
  "action_items": [
    {
      "title": "如果语音中提到需要去做的具体待办事项，提取成简短待办标题（没有待办则返回空数组 []）",
      "due_time_hint": "如果提到了时间如 15:00 则填 HH:MM，否则填 null"
    }
  ]
}"""
    resp = client.models.generate_content(
        model=get_gemini_model(),
        contents=[
            types.Part.from_bytes(data=audio_bytes, mime_type=mime_type),
            prompt,
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.2,
        ),
    )
    parsed = json.loads(resp.text or "{}")
    return {
        "analyzed": True,
        "title": parsed.get("title") or "语音速记",
        "transcript": parsed.get("transcript") or "",
        "action_items": parsed.get("action_items") or [],
    }
