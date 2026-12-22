@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0.." || exit /b 1
set "NODE_OPTIONS="
set "NODE_PATH=%~dp0soloq-windows\node_modules"
set "PATH=%~dp0soloq-windows;%PATH%"
set "CARGO_TARGET_DIR=%CD%\desktop\target"
set "SOLOQ_NODE=%~dp0soloq-windows\node.exe"
if not exist "%SOLOQ_NODE%" (
  echo No se encuentra el Node local de SoloQ Lab.
  goto error
)
if not exist "%CARGO_TARGET_DIR%\x86_64-pc-windows-msvc\release\soloq-lab-desktop.exe" goto missing
if not exist "web\dist\server\index.js" goto missing
if not exist "web\dist\client\index.html" goto missing
echo SoloQ Lab - Candidato de Windows x64
"%SOLOQ_NODE%" --version || goto error
"%SOLOQ_NODE%" desktop\run.mjs candidate
if errorlevel 1 goto error
popd
exit /b 0
:missing
echo Falta la compilacion. Extrae el ZIP del candidato en la raiz del proyecto.
:error
echo No se pudo abrir SoloQ Lab. Revisa el mensaje anterior.
popd
pause
exit /b 1
