@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title AI Zhenyuan Help Me - Cloudflare Share

where powershell >nul 2>&1
if %ERRORLEVEL% equ 0 (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0share.ps1"
    if %ERRORLEVEL% equ 0 goto :EOF
    echo.
    echo [Notice] Tunnel finished or closed.
    pause
    goto :EOF
)

echo [ERROR] PowerShell is required to run share.bat
pause
