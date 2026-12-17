@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title AI Zhenyuan Help Me - Stop

where powershell >nul 2>&1
if %ERRORLEVEL% equ 0 (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0stop.ps1"
    goto :EOF
)

echo [ERROR] PowerShell is required to stop background services.
pause
