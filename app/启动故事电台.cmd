@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title NightDesk 0.5.3
set "NODE_OPTIONS="
if not exist "runtime\node.exe" (
 echo 请先完整解压压缩包。找不到随附的运行程序。
 pause
 exit /b 1
)
"runtime\node.exe" server.mjs --open
if errorlevel 1 pause
