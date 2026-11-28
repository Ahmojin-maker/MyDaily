@echo off
chcp 65001 >nul
title 登录 Expo 免费账号
echo ========================================================
echo 🔐 正在打开浏览器登录 Expo 免费账号 ...
echo 💡 提示：如果没有账号，在打开的网页里免费注册一个即可（也支持 Google / GitHub 登录）
echo 💡 电脑网页登录成功后，手机打开 Expo Go 点右上角头像登录【同一个账号】即可！
echo ========================================================
set "PATH=C:\Program Files\nodejs;%PATH%"
cd /d "%~dp0mobile"
call "C:\Program Files\nodejs\npx.cmd" expo login
echo.
echo ✅ 当前已登录账号：
call "C:\Program Files\nodejs\npx.cmd" expo whoami
pause
