@echo off
chcp 65001 >nul
title MyDaily 一键启动 (支持手机 5G 流量直连)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start_5g_mode.ps1"
pause
