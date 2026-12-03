@echo off
setlocal
cd /d "%~dp0"
echo Keep this window open until installation finishes.
python start-rastnegar.py %*
if errorlevel 1 pause
