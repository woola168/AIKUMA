@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title AI Zhenyuan Help Me - Status

where powershell >nul 2>&1
if %ERRORLEVEL% equ 0 (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0status.ps1"
    goto :EOF
)

echo [ERROR] PowerShell is required to check status.
pause
