@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo SoloQ Lab necesita Node.js 22.13 o posterior con npm.
  echo Instala Node.js desde https://nodejs.org/ y vuelve a abrir este archivo.
  pause
  exit /b 1
)
node scripts\desktop.mjs
if errorlevel 1 pause
endlocal
