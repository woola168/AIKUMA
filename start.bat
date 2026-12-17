@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title AI Zhenyuan Help Me - Server

:: 1. Prefer launching via PowerShell for full UTF-8 support and clean UI
where powershell >nul 2>&1
if %ERRORLEVEL% equ 0 (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run.ps1"
    if %ERRORLEVEL% equ 0 goto :EOF
    echo.
    echo [Notice] Server finished or interrupted.
    pause
    goto :EOF
)

:: 2. Pure ASCII batch fallback (immune to Windows CP950 UTF-8 parsing bugs)
echo ========================================================
echo   Starting AI Zhenyuan Help Me Server...
echo ========================================================
echo.

set "PYCMD="
python --version >nul 2>&1
if %ERRORLEVEL% equ 0 (
    set "PYCMD=python"
) else (
    py -3 --version >nul 2>&1
    if %ERRORLEVEL% equ 0 (
        set "PYCMD=py -3"
    ) else (
        py --version >nul 2>&1
        if %ERRORLEVEL% equ 0 (
            set "PYCMD=py"
        )
    )
)

if not defined PYCMD (
    echo ========================================================
    echo   [ERROR] Python is not installed or not in PATH!
    echo ========================================================
    echo   This computer does not have Python, or it was not added
    echo   to PATH during installation.
    echo.
    echo   Solution:
    echo   1. Download Python from: https://www.python.org/downloads/
    echo   2. When installing, check: [Add python.exe to PATH]
    echo.
    pause
    exit /b 1
)

echo [OK] Python found: %PYCMD%

if exist ".venv" (
    ".venv\Scripts\python.exe" -c "import sys" >nul 2>&1
    if %ERRORLEVEL% neq 0 (
        echo [INFO] Existing .venv was copied from another machine. Rebuilding...
        rmdir /s /q ".venv" >nul 2>&1
    )
)

if not exist ".venv" (
    echo [1/3] Creating virtual environment...
    %PYCMD% -m venv .venv
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] Failed to create virtual environment.
        pause
        exit /b 1
    )
    echo [OK] Virtual environment created.
)

echo [2/3] Installing dependencies...
call ".venv\Scripts\python.exe" -m pip install --upgrade pip >nul 2>&1
call ".venv\Scripts\pip.exe" install -r requirements.txt
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Failed to install dependencies.
    pause
    exit /b 1
)

echo [3/3] Starting server at http://localhost:8000 ...
start "" "http://localhost:8000"
set PYTHONIOENCODING=utf-8
".venv\Scripts\python.exe" main.py
if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERROR] Server stopped.
    pause
    exit /b 1
)

pause
