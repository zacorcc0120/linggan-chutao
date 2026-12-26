@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 灵感出逃 · 雁山区线下AI沙龙全场互动系统

echo ======================================================
echo   正在启动「灵感出逃」互动服务...
echo ======================================================
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000/screen"
node server.js
pause
