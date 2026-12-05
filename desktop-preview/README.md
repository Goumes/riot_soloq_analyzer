# SoloQ Lab · Demostración de rango en Windows

Ejecutable de prueba portable para Windows x64 con [WebView2 Evergreen](https://developer.microsoft.com/microsoft-edge/webview2/) instalado. Incluye la vista de rango y un perfil sintético en el propio paquete. Windows puede mostrar SmartScreen porque el ejecutable de prueba no tiene firma.

## Prueba manual

1. Descarga el artefacto Windows x64 desde el run de GitHub Actions y extrae el ZIP. Comprueba el commit en `build.json` y compara el SHA-256 de `Get-FileHash .\soloq-lab-rank-preview.exe` con `SHA256SUMS.txt`.
2. Después de la descarga, desconecta Internet y abre `soloq-lab-rank-preview.exe`. Debe abrir **Perfil de demostración** directamente y mostrar **LP observados**.
3. Comprueba el ascenso de 15 a 42 LP y la bajada de 23 a 0 LP. Abre **Tramos sin continuidad (1)** y verifica el motivo y el corte entre el 5 y el 23 de octubre. Usa **Observación que quieres revisar** para seleccionar el 5 o el 25 y ver la victoria o la derrota sintéticas en **Partidas conocidas entre estas observaciones**.

## Desarrollo

Con Node 22.20 o posterior, `npm --prefix web ci` instala las dependencias de interfaz. Ejecuta `npm run dev:rank-preview` para iterar con recarga en un navegador de Linux o Windows. `npm run build:rank-preview` y `npm run preview:rank-preview` sirven la compilación local. Para probarla con Playwright, instala Chromium con `npm --prefix web exec playwright install chromium` y ejecuta `npm run test:rank-preview` después de compilar.

Desde Windows con Visual Studio Build Tools (C++), Windows SDK, Rust 1.100.1 y el target `x86_64-pc-windows-msvc`, `npm run build:desktop` genera `desktop-preview/target/x86_64-pc-windows-msvc/release/soloq-lab-rank-preview.exe`. Abre ese archivo para comprobar la build de producción. El perfil sintético vive en memoria. WebView2 usa un identificador de aplicación dedicado y la prueba automatizada crea un perfil desechable.

El [workflow](../.github/workflows/windows-rank-preview.yml) valida el ejecutable compilado en Windows antes de subirlo. La retención solicitada para el artefacto es de 14 días. El cambio [windows-rank-preview](../openspec/changes/archive/2026-12-04-windows-rank-preview/tasks.md) registra el estado del punto de control.

## Medición comparativa

Ejecuta el workflow manualmente con `benchmark` activado. El artefacto incluye `benchmark.json`, con las muestras de Chromium, Tauri/WebView2 y Electron 45.2.1 sobre la misma compilación de rango. El guion descarta un lanzamiento de calibración por candidato, iguala el viewport CSS y la escala de WebView2 y rota el orden de las 30 repeticiones por candidato. Incluye CPU y memoria del árbol de procesos tras un minuto en reposo y 120 intervalos entre callbacks de animación al desplazar la vista y cambiar de medida.

Electron usa una ventana de laboratorio y un perfil temporal por lanzamiento. El workflow verifica la huella del runtime y comprueba por separado la apertura PWA sin servidor. Los guiones independientes cubren [PWA](../experiments/desktop-pwa/README.md) y [dashboard, vídeo y puente local](../experiments/desktop-web/README.md).

Para verificar el guion solo con Chromium, compila con `npm run build:rank-preview`, inicia `npm run preview:rank-preview` y ejecuta `node web/scripts/benchmark-rank-preview.mjs` desde otra terminal. En este modo Chromium se abre sin interfaz y el informe solo incluye ese navegador.
