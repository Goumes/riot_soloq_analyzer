# SoloQ Lab

Espacio privado para revisar partidas de League of Legends, entender el progreso y elegir qué entrenar con evidencia. El primer producto objetivo es una aplicación Windows x64 con perfiles guardados en el PC, consulta de datos sincronizados sin conexión y Coach con la cuenta personal de ChatGPT. Tauri y WebView2 alojan la interfaz React. El motor analítico compartido sigue en TypeScript.

El grupo privado puede descargar el [instalador RC.6 para Windows x64](https://github.com/Goumes/soloq-lab-private-releases/releases/tag/v2.0.0-rc.6). SoloQ Lab abre el historial local sin conexión. Para sincronizar, el responsable autoriza el equipo una sola vez mediante su [identificador público](docs/riot-sync-private.md#autorizar-un-equipo). La interfaz web local permite probar las funciones compartidas. [Roadmap](docs/rewrite-roadmap.md) · [Arquitectura](docs/architecture.md).

## Desarrollo

Para ejecutar la interfaz local desde el navegador con Node.js 22.20 o posterior:

```bash
npm run setup
npm run spec:setup
npm run build
npm start
```

Abre <http://127.0.0.1:5173>. Para recarga durante el desarrollo, prepara `web/.dev.vars` a partir del ejemplo y ejecuta `npm run dev`. Puedes importar una copia para revisar partidas y consultar el Plan. El Coach de navegador local usa Python 3.12 y el puente de Codex. Ejecuta `npm run coach:setup` y luego `npm run coach` en otra terminal. El catálogo y la cuota proceden de la sesión conectada.

Para desarrollo con Tauri en Windows y la prueba optimizada aislada, usa los [comandos de escritorio](docs/desktop-local.md). Para trabajar sobre contratos y dependencias, consulta [AGENTS.md](AGENTS.md) y [Desarrollo con OpenSpec](docs/spec-driven-development.md).

## Traer tu progreso de Windows

1. En una instalación anterior, abre **Datos y conexiones → Respaldo completo** y guarda un archivo por perfil.
2. En la aplicación local, selecciona **Datos y conexiones → Importar análisis** o **Añadir cuenta** para un perfil adicional.
3. Comprueba cuenta de Riot, partidas, cronologías, Plan y conversaciones. Conserva la copia original en privado hasta verificar la recuperación.

El formato v3 guarda historial, rango, objetivos, notas, sesiones, conversaciones y preferencias, excluidas las credenciales. La copia completa admite hasta 1.500 partidas y 25 MiB, sujeta al presupuesto de la transacción. Un historial v3 simple admite hasta 1.000 partidas. Al restaurar en un perfil existente, se conservan sus ediciones y se añaden los registros de coaching que falten. La importación en el instalador Tauri forma parte de su aceptación.

## Verificación y distribución

```bash
npm run repo:setup
npm run typecheck
npm run lint
npm test
npm run spec:check
npm run build
npm --prefix web exec playwright install chromium
npm run test:e2e
```

El primer hito se entregará por un canal privado tras comprobar instalación, actualización y recuperación. El repositorio conserva el prototipo Worker/D1 y su [guía histórica de alojamiento](docs/releases.md). Web alojada, móvil y PWA quedan diferidos en el roadmap.

## Licencia

El código original de SoloQ Lab se distribuye bajo la [licencia MIT](LICENSE).
Las dependencias, los materiales de terceros, los datos y las marcas de Riot Games conservan sus propios términos y derechos. La licencia no concede derechos sobre ellos.

SoloQ Lab is not endorsed by Riot Games and does not reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
