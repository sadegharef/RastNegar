@echo off
setlocal
cd /d "%~dp0"
if /i not "%~1"=="--repair-file-icons" echo Keep this window open while using the local app.
python start-rastnegar.py %*
set "RASTNEGAR_EXIT=%errorlevel%"
if not "%RASTNEGAR_EXIT%"=="0" if /i not "%~1"=="--repair-file-icons" pause
exit /b %RASTNEGAR_EXIT%
