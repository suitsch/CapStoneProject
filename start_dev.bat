@echo off
setlocal

REM --- Root directory without trailing backslash ---
set ROOT_DIR=%~dp0
if "%ROOT_DIR:~-1%"=="\" set ROOT_DIR=%ROOT_DIR:~0,-1%
echo Root directory: "%ROOT_DIR%"

REM --- Start Node server in a new terminal window ---
start "" cmd /k "cd /d "%ROOT_DIR%" && node server.js"

REM --- Start React + Vite in a new terminal window ---
start "" cmd /k "cd /d "%ROOT_DIR%" && npm run dev"

REM --- Start SBCL wrapper in the current terminal ---
cd "%ROOT_DIR%"
sbcl --load wrapper.lisp
