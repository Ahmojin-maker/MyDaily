from __future__ import annotations

import json
import secrets
from pathlib import Path
from dotenv import dotenv_values

BASE_DIR = Path(__file__).resolve().parent
ENV_FILE = BASE_DIR / ".env"
TOKEN_FILE = BASE_DIR / ".garmin_tokens" / "garmin_tokens.json"
OUT_FILE = BASE_DIR / "render_secrets.env"


def main() -> int:
    vals = dotenv_values(ENV_FILE) if ENV_FILE.exists() else {}
    existing_out = dotenv_values(OUT_FILE) if OUT_FILE.exists() else {}

    email = (vals.get("GARMIN_EMAIL") or "").strip()
    password = (vals.get("GARMIN_PASSWORD") or "").strip()
    is_cn = (vals.get("GARMIN_IS_CN") or "true").strip()
    gemini_key = (vals.get("GEMINI_API_KEY") or "").strip()

    # Preserve existing API_SECRET_TOKEN if already generated once
    api_token = (
        vals.get("API_SECRET_TOKEN")
        or existing_out.get("API_SECRET_TOKEN")
        or f"md_{secrets.token_urlsafe(18)}"
    ).strip()

    token_compact = ""
    if TOKEN_FILE.exists():
        raw_json = json.loads(TOKEN_FILE.read_text(encoding="utf-8"))
        token_compact = json.dumps(raw_json, separators=(",", ":"), ensure_ascii=False)

    lines = [
        f"GARMIN_EMAIL={email}",
        f"GARMIN_PASSWORD={password}",
        f"GARMIN_IS_CN={is_cn}",
        f"GEMINI_API_KEY={gemini_key}",
        f"API_SECRET_TOKEN={api_token}",
    ]
    if token_compact:
        lines.append(f"GARMIN_TOKEN_JSON={token_compact}")

    OUT_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("=" * 60)
    print("✅ 云端一键粘贴配置文件已生成！")
    print(f"📄 文件位置：{OUT_FILE}")
    print(f"🔐 已为你自动生成云端专属安全口令 (API_SECRET_TOKEN)：{api_token}")
    print(f"🎫 佳明免登录凭证已打包：{'是' if token_compact else '否'}")
    print("=" * 60)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
