@echo off
setlocal EnableExtensions DisableDelayedExpansion
title SoloQ Lab - Contraste de modo
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_EXTRA_CA_CERTS="
set "NODE_USE_ENV_PROXY=0"
"%~dp0..\..\.tools\soloq-windows\node.exe" "%~dp0mode.mjs" 2>nul
if errorlevel 1 echo No se pudo iniciar el ensayo. Comprueba el entorno local de SoloQ.
echo.
echo Comparte solo el resumen o la etapa. Pulsa una tecla para cerrar.
pause >nul
