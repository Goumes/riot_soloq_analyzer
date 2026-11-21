# Instaladores y releases

El repositorio distribuye el instalador desde sus
[Releases](https://github.com/Goumes/riot_soloq_analyzer/releases).
El flujo `.github/workflows/windows-release.yml` se activa al subir cambios del
producto a `develop`, la rama por defecto. Un cambio solo de documentación o de
pruebas de la web no publica una versión. Los commits exclusivamente `docs:`,
`test:`, `style:` o `ci:` tampoco generan otro instalador. También admite ejecución manual.

## Versionado

Se calcula a partir de la última release publicada y los commits posteriores:

- `feat:` o `feat(ámbito):`: incremento menor.
- `fix:`, rendimiento, dependencias u otros cambios del producto: incremento de parche.
- `!:` o `BREAKING CHANGE:`: incremento mayor.
- Primera release: versión base de `package.json`.

La versión se inyecta en el paquete de escritorio que se construye. El tag de
la release apunta al SHA exacto del código probado; no se generan commits
automáticos ni bucles de publicación. Una ejecución manual permite elegir
`auto`, `patch`, `minor` o `major`. No se reutilizan versiones ya publicadas.

## Comprobaciones antes de publicar

1. Pruebas Python, JavaScript y TypeScript, tipos, lint y recorridos de navegador con Chromium.
2. Compilación de la web y congelado de Python con sus dependencias.
3. Verificación SHA-256 del Node oficial incluido y preparación de Codex, workerd
   y el runtime de Visual C++ local.
4. Generación del instalador NSIS con identidad estable.
5. Instalación en Windows, arranque sin Node/Python/npm en PATH, escritura de un
   borrador en la base, reinstalación y comprobación de que sigue guardado.
6. Publicación del instalador y su SHA-256 solo si han pasado los pasos anteriores. GitHub añade las notas automáticas y usa `docs/release-notes/v<versión>.md` si existe.

Los permisos de escritura se limitan al job de publicación; la compilación tiene
solo lectura del repositorio. No necesita una API key personal de GitHub en la
aplicación. El token efímero de Actions publica el tag y los archivos. El
instalador nunca incluye `.dev.vars`, bases personales, objetos del jugador,
credenciales de ChatGPT ni el paquete privado de migración.

Las versiones se descargan desde GitHub y el instalador actualiza la instalación
existente. No se almacena un token de GitHub en el cliente ni se instala una
actualización durante una partida o conversación.

## Construcción local de un instalador

Desde Windows x64 con Node >=22.13, Python >=3.12 y Visual Studio Build Tools:

```powershell
npm ci
python -m pip install -e .[dev] pyinstaller==6.22.3
npm ci --prefix web
npm ci --prefix desktop/runtime
npm --prefix web run build
python scripts/build_installer.py
npm run installer:dist
```

El `.exe` aparece en `release/`, excluido de Git. El instalador funciona sin estas
herramientas en el equipo del usuario. La firma de código puede configurarse con
el mecanismo de certificados de electron-builder; no se incluyen certificados
ni claves privadas en el repositorio.
