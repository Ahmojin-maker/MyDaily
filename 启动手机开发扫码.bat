@echo off
chcp 65001 >nul
title MyDaily 手机端预览服务 (Expo)
echo ========================================================
echo 📱 正在启动 MyDaily 手机端扫码服务 ...
echo 💡 手机与电脑在同一局域网时，用 iPhone 相机或 Expo Go 扫描下方二维码即可打开！
echo ========================================================
set "PATH=C:\Program Files\nodejs;%PATH%"
set "REACT_NATIVE_PACKAGER_HOSTNAME=172.17.108.5"
cd /d "%~dp0mobile"
call "C:\Program Files\nodejs\npx.cmd" expo start --lan
pause
