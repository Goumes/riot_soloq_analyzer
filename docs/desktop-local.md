# SoloQ Lab en escritorio local

El host Tauri de verificación ejecuta la interfaz React y la API Worker vigentes. Los modos de desarrollo y prueba usan D1 local con el mismo esquema que la web. El candidato persistente usa Node y SQLite, elegidos en la comparación Windows de [integración](../openspec/changes/archive/2026-12-12-integrate-tauri-desktop/tasks.md). El motor y los contratos analíticos siguen compartidos en TypeScript.

| Operación | Comando |
|---|---|
| Preparar un clon | `node desktop/run.mjs setup` en cada sistema. |
| Desarrollar con recarga | `node desktop/run.mjs dev` en Windows. En Linux o Dev Container, `node desktop/run.mjs dev --browser`. |
| Verificar rápido | `npm run check:core` para TypeScript y repositorio, `npm run spec:check` para los contratos, y `python -m unittest discover -s tests` con el paquete instalado para el puente. |
| Validar el escritorio actual | `node desktop/run.mjs check`. Para la cobertura completa de CI añade las comprobaciones aplicables de la [matriz](spec-driven-development.md#validación-y-coste), incluido Windows nativo cuando corresponda. |
| Compilar y ejecutar en modo optimizado | En Windows, `node desktop/run.mjs build` seguido de `node desktop/run.mjs preview`. En Linux, añade `--browser` a ambos. `node desktop/run.mjs smoke` reutiliza la última build web. |
| Ensayar el instalador Windows x64 | `pwsh -File desktop/package-windows.ps1 -Version 2.0.0-rc.1` en un entorno de compilación con Node 22.23.5 y Python 3.12.10 x64. La aceptación del instalador corresponde a 2d del [roadmap](rewrite-roadmap.md#orden-de-trabajo-vigente). |

## Candidato persistente en Windows x64

Tras `node desktop/run.mjs build`, abre el candidato con `node desktop/run.mjs candidate` usando Node 22.23.5 y WebView2. El lanzador inicia el servicio SQLite y el host Tauri compilado. Windows conserva los datos bajo `%LOCALAPPDATA%\SoloQ Lab\candidate`. `profile.sqlite` es la autoridad para los perfiles de esa instalación. La carpeta `webview` contiene el estado del navegador. Se permite un solo lanzador por directorio de datos.

Este candidato funciona con la interfaz y el almacén locales. Sin credencial conserva la revisión offline. El WebView sigue restringido al origen local. Para traer un perfil previo, exporta su respaldo v3 en la instalación de origen e impórtalo en el candidato. Los almacenes de desarrollo y del preview sintético conservan sus propios directorios. SQLite aplica las migraciones y sus huellas en la misma transacción. Conserva una copia v3 antes de actualizar a una versión con cambios de esquema.

Los catálogos y los iconos públicos se sirven por el origen local. El servicio los guarda bajo el directorio del candidato en `riot-assets.sqlite`. Al reabrir sin red puedes seguir viendo los recursos descargados que se conservan en esa caché. Los recursos que falten usan las alternativas de texto de la interfaz.

### Repeticiones en el clon de pruebas

**Estado del 29 de diciembre de 2026.** En el candidato privado, el jugador ya verificó la apertura de una SoloQ descargada, la descarga y apertura en otro perfil, el aviso de versión incompatible y la restauración de Replay API. Windows atribuyó la escucha de 127.0.0.1:2999 al mismo proceso ajeno antes, durante y después de la repetición. Con el juego cerrado, **Comprobar conexión con League** permite revisar esa escucha sin iniciar la reproducción. El reloj, la pausa y los saltos se han probado con un reproductor simulado. El instalador no incorpora este adaptador.

Para retomar el desarrollo, leer primero el [punto de reanudación de OpenSpec](../openspec/changes/review-replays-with-coach/tasks.md) y el [último fallo de Windows](../openspec/changes/review-replays-with-coach/windows.md#bloqueo-de-propietario-en-windows). El [ensayo pendiente](../openspec/changes/review-replays-with-coach/windows.md#pruebas-acumuladas-para-windows) empieza con el juego cerrado. El contenedor ignora el reenvío automático de 2999 y mantiene 5173 para la web. Si VS Code ya tiene un reenvío de desarrollo en la dirección local de Replay API, detener solo esa fila en **Puertos** antes de iniciar la repetición. En un espacio de trabajo ya abierto se puede establecer `"remote.portsAttributes": { "2999": { "onAutoForward": "ignore" } }` en los ajustes del proyecto, conservando las demás entradas. No es necesario modificar los ajustes globales.

En el clon conjunto, conservar el host Tauri y el perfil persistente. Si cambia la web, ejecutar `npm run build` en ese clon y verificar `web/dist/client/index.html` y `web/dist/server/index.js`. Los módulos de escritorio se leen al iniciar. Cerrar la repetición y pulsar **Terminar revisión oficial** para restaurar el ajuste. Al probar una nueva revisión, cerrar SoloQ y volver a abrir `.\.tools\SoloQ.cmd` sin elevar permisos, con el cliente de League iniciado en la cuenta del perfil. SoloQ gestiona el ajuste de Replay API automáticamente.

### Abrir la build comprobada por CI

Descarga el artefacto `soloq-lab-windows-candidate-<sha>` del run de **Aplicación integrada en Windows x64**. Usa un clon en el commit que indica `manifest.json` y extrae el ZIP en la raíz del clon. El manifiesto contiene la huella SHA-256 de cada archivo de la build. En Windows x64 con Node.js 22, Python 3.12 y WebView2, prepara las dependencias y abre el candidato desde PowerShell.

```powershell
npm --prefix web ci
npm ci
py -3.12 -m venv .venv-windows
.\.venv-windows\Scripts\python.exe -m pip install .
$env:CARGO_TARGET_DIR = Join-Path (Get-Location) 'desktop\target'
node desktop/run.mjs candidate
```

Si ya probaste un candidato anterior, cierra su ventana, actualiza el clon al commit del nuevo manifiesto y copia los nuevos `desktop/target` y `web/dist`. El perfil y la sesión del Coach se leen del directorio local de Windows, fuera del clon.

### Aceptar el instalador Windows de 2d

El ensayo de CI instala y reabre un perfil sintético desde fuera del clon. Para la aceptación, usa una cuenta estándar limpia en el equipo Windows x64 de destino. Conserva el instalador recibido, su manifiesto y el instalador previo necesario para recuperación.

El comando de empaquetado deja el instalador NSIS en `desktop\target\x86_64-pc-windows-msvc\release\bundle\nsis`. Al preparar un hito etiquetado, los parámetros `-ReleaseTag` y `-SourceRef` comprueban que el checkout, la versión y la rama remota coinciden con la procedencia esperada.

El [canal privado de RC.6](https://github.com/Goumes/soloq-lab-private-releases/releases/tag/v2.0.0-rc.6) contiene el instalador, el manifiesto, el changelog y la información de firma. La RC.7 se reserva para ensayos internos. Conserva el instalador anterior y una copia de tu perfil antes de actualizar.

1. Compara `Get-FileHash -Algorithm SHA256 -LiteralPath <instalador>` con `sha256` de cada manifiesto y registra el resultado. Comprueba la firma con `Get-AuthenticodeSignature -LiteralPath <instalador>`. Registra la versión, el equipo, Windows, WebView2 y si la política de la cuenta estándar permite usar el archivo.
2. Instala y abre desde el menú Inicio. En el canal de grupo, sigue la [autorización del equipo](riot-sync-private.md#autorizar-un-equipo). Sincroniza, abre una partida y conserva una copia recuperable del perfil para el ensayo de actualización.
3. Cierra la aplicación y vuelve a abrirla sin red. Comprueba los datos guardados. Reconecta y completa un turno de Coach que cite esa partida con la cuenta de ChatGPT elegida. Registra únicamente el resultado, sin claves, datos de sesión ni identidades.
4. Interrumpe una actualización en la cuenta de ensayo. Recupera el arranque con el instalador anterior y comprueba que el mismo perfil conserva sus partidas y su conversación. Registra qué fase se interrumpió y la intervención necesaria para recuperar.
5. Registra las medidas de arranque, dashboard, navegación, filtros, CPU, RAM y fluidez con los umbrales de 2d. Para el reposo, ejecuta `node scripts/measure-desktop-windows.mjs <PID-del-iniciador>` con el PID raíz de la aplicación instalada. [Umbrales de aceptación](rewrite-roadmap.md#orden-de-trabajo-vigente).

Para el ensayo de 2c, configura Riot con el diálogo del apartado siguiente. Sincroniza el perfil y abre el rango, la partida recién descargada y su cronología. Cierra la ventana, desconecta la red y vuelve a abrir el candidato para comprobar que conserva esos datos. Al reconectar, inicia sesión en ChatGPT y pide al Coach que revise esa partida usando la evidencia guardada. Comprueba que su cita abre la partida correcta. Conserva el SHA y los resultados de cada paso sin guardar claves ni datos de sesión.

### Ensayo personal con credencial local de desarrollo

La edición privada usa el servicio centralizado con autorización por equipo. Sus usuarios no necesitan configurar una clave de Riot. Los pasos siguientes solo corresponden al ensayo local.

Configura la credencial con `powershell -NoProfile -File desktop/riot-key.ps1`. Introduce la clave en el diálogo enmascarado y vuelve a abrir el candidato. El servicio abre el archivo DPAPI protegido para tu cuenta de Windows y realiza las consultas HTTPS de cuenta, rango, partidas y cronologías. Para renovar la clave, ejecuta el mismo comando. Usa `-Remove` y reinicia el candidato para retirar la credencial. La conservación del perfil y de las copias v3 es independiente de la credencial. [Protección DPAPI de PowerShell](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/convertfrom-securestring#description).

El portal de Riot distingue la clave de desarrollo, que vence cada 24 horas, de la clave personal que se solicita mediante el registro del producto. La segunda admite proyectos de alcance personal o de comunidad privada reducida según la autorización del producto. La clave del grupo se custodia en el backend. [Tipos de clave de Riot](https://developer.riotgames.com/docs/portal#api-keys) · [Política de seguridad de League of Legends](https://developer.riotgames.com/docs/lol#developer-api-policy_security).

### Coach en el candidato

Prepara Python 3.12, el puente y el ejecutable fijado de Codex con `npm run coach:setup`. El candidato inicia el puente en un puerto local exclusivo y guarda su sesión bajo `%LOCALAPPDATA%\SoloQ Lab\candidate\coach`. En el Coach, inicia sesión en ChatGPT mediante el navegador del sistema. Cerrar sesión desde SoloQ Lab gestiona la sesión de esta instalación. El Coach de escritorio puede consultar el historial del perfil, abre una conversación local con evidencia y prepara tarjetas de objetivos y planes. El jugador decide desde la conversación del perfil activo tras completarse el turno.

## Windows x64

Usa un clon nativo y una terminal PowerShell con Node.js 22, Python 3 con el lanzador `py`, Rustup, WebView2 y Visual Studio Build Tools con la carga de trabajo **Desarrollo para el escritorio con C++** y el SDK de Windows. El proyecto fija Rust 1.100.1 y conserva el lockfile de Cargo. [Requisitos de Tauri para Windows](https://v2.tauri.app/start/prerequisites/#windows).

```powershell
node desktop/run.mjs setup
node desktop/run.mjs dev
```

`setup` instala las dependencias de ambos lockfiles npm, configura el escáner de repositorio y prepara la toolchain de Windows. `dev` compila el host en modo depuración, aplica las migraciones a la base dedicada y abre la ventana con recarga de la interfaz tras editar el código. Los cambios en Rust requieren reiniciar el comando. El lanzador supervisa el proceso del Worker y limpia su configuración temporal al cerrar la sesión.

```powershell
node desktop/run.mjs build
node desktop/run.mjs preview
node desktop/run.mjs check
```

`build` crea los recursos de producción y el ejecutable Windows x64 optimizado. `preview` abre esa compilación mediante WebView2 con una base vacía descartable e imprime el PID del lanzador para medir sus procesos. Prueba la importación de una copia sintética y navega por resumen, historial, revisión y exportación. `check` ejecuta la comprobación de tipos, lint, pruebas del repositorio, OpenSpec, build web, smoke del Worker y formato y pruebas del host en Windows. `node desktop/run.mjs smoke` comprueba la última compilación web con un D1 recién migrado.

Para acreditar la revisión sintética del host, ejecuta `./desktop/test-windows.ps1` sobre esa build y luego abre `node desktop/run.mjs preview` para recorrer la interfaz. Importa el respaldo sintético desde **Datos y conexiones → Importar análisis**. En **Mis partidas**, abre una partida y comprueba que **Cronología** muestra sus eventos. En **Vídeo**, selecciona el WebM local, reproduce y desplázate a otro instante. Vuelve a **Datos y conexiones → Respaldo completo** y compara `schema_version`, el perfil y los identificadores de partida del JSON descargado con los de la entrada. Cierra la ventana y comprueba que terminan el lanzador y el servicio. Anota el SHA, la versión de Windows y de WebView2, las huellas de las entradas sintéticas y el resultado de cada paso junto a la tarea 1.1.

## Dev Container Linux

```bash
node desktop/run.mjs setup
node desktop/run.mjs dev --browser
node desktop/run.mjs build --browser
node desktop/run.mjs preview --browser
node desktop/run.mjs check
```

Los comandos con `--browser` muestran la URL loopback y se cierran con Ctrl+C. Puedes abrirla mediante el reenvío privado de puertos de VS Code. El modo navegador usa el mismo servicio que la aplicación Windows. Ejecuta las comprobaciones del WebView2 y del binario desde Windows. Los dos entornos instalan sus propias dependencias con `setup`. Si ambos ven el mismo checkout, usa un clon separado por sistema para que npm no sustituya módulos nativos del otro.

Con una build optimizada y Chromium de Playwright instalado, reutiliza la prueba de dashboard, historial, revisión, exportación y vídeo contra el Worker de escritorio.

```bash
npm --prefix web exec playwright install chromium
node --experimental-transform-types experiments/desktop-dashboard/benchmark.mjs --desktop 3
```

El informe incluye entorno, runtime y muestras. La prueba siembra cinco partidas sintéticas en un D1 desechable y comprueba el cierre del puerto. En Windows, `desktop/test-windows.ps1` comprueba además la apertura y el cierre de la ventana Tauri y su Worker. El workflow manual **Aplicación integrada en Windows x64** ejecuta ambas comprobaciones y conserva el informe de Chromium.

En el Dev Container observado, un ciclo sintético de creación, lectura y borrado de 600 archivos de 32 KiB dio una mediana de 10.288 ms en el montaje 9p del repositorio y 181 ms en el sistema de archivos local de `/tmp` en tres repeticiones. La cifra caracteriza operaciones de archivos pequeños. Para comparar tiempos de compilación o acelerar cambios intensivos en E/S, trabaja en un clon del sistema de archivos Linux, con dependencias instaladas allí. Vite en desarrollo y las salidas de Cargo usan rutas de caché locales. Define `CARGO_TARGET_DIR` si necesitas otro disco para la caché de Cargo.

## Verificar los lanzadores desde un clon limpio

Ejecuta `node desktop/run.mjs setup`, compila con `node desktop/run.mjs build` y reutiliza esa build con `node desktop/run.mjs smoke`. En Linux o Dev Container, añade `--browser` al comando de build. Después ejecuta `node --experimental-transform-types experiments/desktop-launchers/verify.mjs`. El ensayo usa un directorio de datos temporal, abre desarrollo y preview, importa una partida sintética y confirma el aislamiento, el cierre del puerto y la retirada del perfil temporal. En GitHub Actions, la opción `verify_launchers` del workflow Windows reproduce el recorrido con la ventana nativa desde un checkout limpio.

## Datos y distribución

- Desarrollo guarda el D1 y el perfil del WebView por separado de la web y de otros clones. Usa una carpeta por clon en `%LOCALAPPDATA%\SoloQ Lab\development` en Windows y en `$XDG_DATA_HOME/SoloQ Lab/development` o `~/.local/share/SoloQ Lab/development` en Linux.
- La prueba optimizada arranca con una base en memoria y un perfil temporal del WebView. El Worker recibe bindings locales explícitos y bloquea sus conexiones salientes. El host requiere un WebView2 Evergreen con la API `ICoreWebView2_22` y filtra sus solicitudes antes de navegar a la aplicación. La política de contenido permite los recursos del origen local y el vídeo local `blob:`. El lanzador excluye las variables de credenciales de los proveedores conocidos en este modo. Usa datos sintéticos en estas sesiones.
- El ejecutable de este incremento se abre mediante el lanzador, que supervisa Node y el Worker local. El host restringe la navegación, las ventanas nuevas, los permisos y las herramientas de desarrollo del WebView. El Worker comprueba el origen de las operaciones privadas de escritorio. Los procesos locales de la cuenta del sistema pueden alcanzar un servicio loopback, por lo que estos modos están destinados a datos sintéticos. Los flujos que necesitan credenciales o una ventana externa precisan su integración explícita antes de distribuir un instalador autónomo. [Arquitectura de SoloQ Lab](architecture.md).
