# SoloQ Lab

Aplicación privada para analizar tus partidas de League of Legends, seguir objetivos
y trabajar con un coach de IA con todo el contexto del jugador. Incluye historial,
refresco desde Riot, métricas, anotaciones, sesiones, exportación/restauración,
repeticiones y chat con herramientas sobre tus propios datos.

## Instalar y arrancar

En Windows, descarga **SoloQ-Lab-Setup-<versión>-x64.exe** desde las
[Releases de GitHub](https://github.com/Goumes/riot_soloq_analyzer/releases/latest).
Ejecuta el instalador y abre **SoloQ Lab** desde el escritorio o el menú Inicio.
La aplicación incluye Chromium, Node, Python, el servidor y el motor del coach;
no requiere instalaciones de herramientas, terminal, npm ni un Companion aparte.

Para actualizar, cierra SoloQ Lab y ejecuta el nuevo instalador. Se conserva la
misma instalación y todos tus datos, guardados fuera de la carpeta del programa.
Antes de migrar una nueva versión se crea una copia privada automática.

Configura Riot, importa tu instalación anterior y consulta la versión desde
**Datos y conexiones**. El coach puede pedirte iniciar sesión con ChatGPT.
League debe estar abierto en este mismo equipo para utilizar las repeticiones.
[Guía de instalación, datos y actualizaciones](docs/windows.md).

## Desarrollo desde el código fuente

Solo el entorno de desarrollo necesita Node.js >=22.13 y Python >=3.12.
Para preparar y ejecutar desde una terminal:

```bash
npm run setup
npm start
```

`setup` instala el motor de coaching fijado en `package-lock.json`, las dependencias
Python y de la web, configura la conexión interna, aplica migraciones y compila.
Conserva tus claves y datos. En Windows utiliza `.venv-windows`; en Linux/macOS,
`.venv`. Para desarrollar, usa `npm run dev`; `npm run build` actualiza la compilación.
Detén la aplicación antes de preparar dependencias o compilar. Un bloqueo de instancia
protege la base y los archivos del proyecto frente a dos arranques simultáneos.

El contenedor sigue sirviendo para desarrollar y revisar la web. El acceso al cliente
de LoL requiere ejecutar la aplicación nativamente en Windows/macOS.

## Configuración y datos

Importa un JSON desde la pestaña de datos o restaura una exportación de SoloQ Lab.
Para traer partidas nuevas, guarda tu **Personal API Key de Riot** desde
**Datos y conexiones** y pulsa **Refrescar**. En desarrollo, se configura como
`RIOT_API_KEY` en `web/.dev.vars`.
La clave sólo se lee en el servidor: no se almacena en la base de datos ni se
devuelve al navegador. En Datos y conexiones puedes comprobar la conexión.

### Cuentas y entrenamientos

Abre el menú de tu cuenta en la **esquina inferior izquierda de la barra lateral**
para cambiar entre entrenamientos. Pulsa **Añadir cuenta**, elige un nombre y un rol
(Top, Jungla, Mid, ADC o Support) e introduce el Riot ID y la región. Necesitas una
clave de Riot configurada; también puedes añadir la cuenta importando su JSON
completo. Después, usa **Refrescar** para traer sus partidas.

Cada cuenta conserva sus propias partidas, objetivos, notas, sesiones y
conversaciones. El rol determina las partidas que se usan en las métricas y en la
selección automática del coach. **Editar entrenamiento** permite cambiar el nombre
y el rol. Una misma cuenta de Riot se registra una sola vez por región.

La selección es independiente en cada pestaña. La última cuenta elegida también se
guarda en la base de datos para nuevas pestañas y sesiones. La clave de Riot y la
sesión y cuota de ChatGPT se comparten entre todos los entrenamientos.
Al actualizar una instalación, sus datos pasan al entrenamiento inicial sin perder
el historial. Para importar otra cuenta, utiliza **Añadir cuenta**; la pestaña Datos
restaura o actualiza únicamente la cuenta seleccionada.

El asistente genera el secreto del puente y sus URLs en `web/.dev.vars`, conservando
tu clave de Riot. No publiques ese archivo. No hay renovaciones diarias de claves ni
formularios que puedan sustituir la clave personal por otra antigua. La migración
retira las credenciales de Riot que se hubieran guardado con versiones anteriores.
Si el cambio de proyecto de Riot cambia el PUUID, el primer refresco verifica la
identidad contra una partida histórica y actualiza la vinculación de esa misma
cuenta. Conserva los identificadores anteriores para aceptar respaldos antiguos;
las partidas, objetivos, conversaciones y notas permanecen intactos.

Los filtros de historial y evolución, las preferencias y los borradores del coach,
objetivos y notas se guardan por cuenta. Antes de cambiar de entrenamiento se espera
al guardado; si falla, se conserva la cuenta actual y se permite reintentar. La
exportación completa incluye estas preferencias y borradores. Los archivos de vídeo
locales pertenecen al navegador y al equipo con League.

| Ubicación | Contenido |
| --- | --- |
| `web/.wrangler/state/` | Base SQL local y objetos con JSON, contexto y evidencias |
| `.coach_runtime/` | Diario privado para recuperar turnos interrumpidos del coach |
| `web/.dev.vars` | Clave personal de Riot y conexión privada con el coach |
| `web/drizzle/` | Migraciones SQL versionadas; nunca datos del jugador |

La exportación desde la aplicación incluye partidas, objetivos, anotaciones,
sesiones e historial del coach de **la cuenta seleccionada**. Para trasladar
**todas las cuentas y la instalación**, detén los
servicios y copia las tres primeras ubicaciones de la tabla. No borres el estado de
Wrangler ni cambies la identidad de la base/bucket para limpiar una compilación.

`npm run db:migrate` aplica únicamente migraciones pendientes y comprueba la huella
de las ya aplicadas. El arranque también ejecuta esta comprobación. No edites una
migración aplicada: añade otra.

Por defecto se usan los puertos `5173` (web) y `8767` (puente privado). Puedes
establecer `SOLOQ_PORT` y `SOLOQ_COACH_PORT` antes del arranque; el configurador guarda
las URLs correspondientes para que ambos servicios coincidan. `SOLOQ_PYTHON`
selecciona el Python de instalación y `SOLOQ_CODEX` un ejecutable alternativo de Codex.
La ubicación de League se guarda desde Datos y conexiones. Opcionalmente,
`SOLOQ_LEAGUE_DIR` establece su valor inicial. El lanzador de Windows elige otro
puerto libre si los puertos habituales están ocupados y abre la URL correcta.

Si trabajas dentro de un Dev Container de VS Code, abre la web desde la pestaña
**Puertos**, en la fila **5173 → Abrir en el navegador**. Puedes ejecutar también
`code --openExternal http://127.0.0.1:5173/` desde la terminal del contenedor para
abrirla mediante la redirección de VS Code.

## Coach y uso de ChatGPT

La pestaña Coach conserva conversaciones, objetivos, propuestas y evidencias en
la base de datos de la aplicación. Cada turno recibe el contexto actualizado y
herramientas limitadas para consultar partidas y proponer objetivos.

El coach habla en términos de juego y acompaña sus conclusiones con enlaces a
partidas, jugadas, situaciones de un minuto concreto u objetivos. Cada enlace abre
sus datos dentro de la aplicación, con nombres legibles y sin mostrar códigos
internos. También se presentan así las citas de conversaciones anteriores y las
propuestas de entrenamiento. Las referencias se comprueban en la cuenta activa;
si sus datos ya no existen, se indica que no están disponibles.

El panel **Uso disponible para coaching** muestra por separado los porcentajes
restantes y la fecha de reinicio que devuelve Codex para tu cuenta de ChatGPT.
Consulta al entrar, cada minuto y al finalizar un turno; también permite refrescar
manualmente. Estos límites corresponden al uso de Codex compartido por la cuenta;
no representan un porcentaje global de todas las modalidades de ChatGPT. Cuando
el proveedor no da una cuota, se indica su ausencia sin inventar un porcentaje.

Consulta [la integración del coach](docs/coach-bridge.md) para autenticación,
contratos y recuperación de turnos.

## Repeticiones

La descarga y apertura de `.rofl` está integrada en la aplicación. Mantén League
abierto hasta ver «Jugar» y la lista de amigos. SoloQ Lab comprueba la disponibilidad
al abrir una repetición y bloquea las acciones si está caducada, no está disponible
o Riot limita la descarga. League reproduce los `.rofl`; los VOD y highlights pueden
revisarse dentro de la web. [Guía de repeticiones](docs/replays.md).

## Comprobaciones

Con la instalación preparada:

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Para las pruebas de navegador, instala Chromium una vez y compila la aplicación:

```bash
npm --prefix web exec playwright install chromium
npm run build
npm run test:e2e
```

En Linux puede ser necesario instalar también las dependencias del navegador con
`npm --prefix web exec playwright install --with-deps chromium`.
Las pruebas arrancan automáticamente una web independiente en el puerto `5174`,
con base de datos, objetos y configuración temporales y cinco partidas sintéticas.
Al terminar, detienen el servidor y eliminan su estado temporal. Simulan el
proveedor y no consumen inferencias ni modifican los datos de tu instalación.
`SOLOQ_TEST_URL` permite probar una instancia ya iniciada; en ese caso debes
preparar sus propios datos de prueba (al menos cinco partidas aptas para coaching).

## Estructura

- `web/`: interfaz React, casos de uso TypeScript, API y persistencia D1/R2 local.
- `coach_bridge/`: adaptador privado entre la aplicación y Codex App Server.
- `league_client/`: módulo nativo para detección, disponibilidad y repeticiones de League.
- `scripts/`: instalación, supervisión, configuración y empaquetado reproducible.
- `tests/`, `web/tests/`, `web/e2e/`: contratos, dominio, servicios y recorridos de usuario.

[Arquitectura y límites de cada módulo](docs/architecture.md).

## Repositorio y credenciales

El repositorio Git está en esta raíz. `npm run setup` activa los hooks que revisan
el contenido de los commits y el historial antes de un push. También puedes
prepararlos con `npm run repo:setup` y ejecutar una auditoría con `npm run repo:check`.
Las credenciales, datos del jugador y archivos de ejecución quedan excluidos;
las plantillas públicas contienen variables vacías. Guarda exportaciones y copias
locales en `exports/` o `backups/`.

[Protecciones del repositorio y comprobaciones](docs/repository-security.md).

## Revisar tu evolución

En **Plan de mejora** puedes elegir la habilidad y los indicadores que quieres
seguir en cada objetivo. Evolución se adapta al objetivo activo y al rol de la
cuenta seleccionada; sus filtros y selecciones se conservan por cuenta. Los
objetivos de otros roles permanecen disponibles en el plan sin ocupar el foco
actual.

Evolución separa las partidas jugadas, las reflexiones vinculadas y las partidas
en las que declaraste aplicar el ejercicio. Permite comparar bloques, consultar
sus datos y abrir una reflexión con el objetivo ya seleccionado. Si faltan datos,
fecha de inicio o muestra suficiente, lo indica sin fabricar un progreso.
**Preparar revisión con el coach** selecciona las partidas y el objetivo y prepara
una pregunta; conserva tu borrador y espera a que tú decidas enviarla.

La revisión de producto, sus decisiones y los límites de las mediciones están en
[la auditoría de UX/UI](docs/ux-audit.md).
