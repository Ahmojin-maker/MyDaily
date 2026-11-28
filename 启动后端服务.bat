@echo off
chcp 65001 >nul
title MyDaily 私人健康与日程管家后台
echo ========================================================
echo 🚀 正在启动 MyDaily 本地后端服务 (端口 8000) ...
echo 💡 请保持此黑色窗口开启，手机即可随时同步佳明手表与 AI 总结
echo ========================================================
cd /d "%~dp0backend"
"%~dp0backend\.venv\Scripts\python.exe" -u server.py
pause
