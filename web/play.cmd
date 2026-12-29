@echo off
rem Double-click to play. Needs Node.js from https://nodejs.org
cd /d "%~dp0"
where node >nul 2>nul || (echo Please install Node.js from https://nodejs.org and try again. & pause & exit /b 1)
node play.mjs %*
pause
