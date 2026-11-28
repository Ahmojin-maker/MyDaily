@echo off
chcp 65001 >nul
title 生成 Render 云端部署环境变量
cd /d "%~dp0backend"
"%~dp0backend\.venv\Scripts\python.exe" export_cloud_env.py
echo.
echo 💡 接下来打开 backend\render_secrets.env 全选复制，粘贴到 Render 的 Add from .env 即可！
pause
