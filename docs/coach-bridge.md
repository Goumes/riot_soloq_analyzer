# Coach integrado con tu cuenta de ChatGPT

SoloQ Lab incluye y gestiona su propio motor Codex y el servicio local que lo
conecta al chat. Usa la autenticación de ChatGPT y solicita
`gpt-6.2-sol` con esfuerzo `high` en cada turno. Comprueba el catálogo de tu
cuenta y la selección confirmada por Codex. Si falla la selección o el proveedor
redirige el turno a otro modelo, el chat muestra el error.

La base de datos de SoloQ Lab conserva las conversaciones, objetivos, contexto, propuestas y evidencias. Cada solicitud recibe el contexto seleccionado desde esa base de datos. Las sesiones del proveedor son efímeras: no importan ni modifican conversaciones existentes de ChatGPT. El uso está sujeto a la disponibilidad y los límites de tu cuenta.

## Arranque

En Windows, instala SoloQ Lab desde las [Releases](https://github.com/Goumes/riot_soloq_analyzer/releases/latest)
y utiliza su acceso directo. Todos los runtimes están incluidos; el usuario no
necesita instalar Node, Python ni Codex. La aplicación prepara automáticamente
la conexión privada. [Instalación y traslado](windows.md).

La versión de Codex está fijada en `0.169.1`. Los comandos siguientes corresponden
exclusivamente al entorno de desarrollo desde el código fuente.

Desde terminal, `npm run setup` prepara la instalación y `npm start` inicia la
aplicación completa. Puedes iniciar sesión desde **Coach de IA** o con
`npm run coach:login`. La configuración privada se carga desde `web/.dev.vars`.

La preparación genera el secreto privado del runtime y configura la conexión
entre ambos procesos. El usuario no tiene que copiar tokens ni emparejar servicios.
El runtime escucha únicamente en `127.0.0.1`; la web realiza las solicitudes
autenticadas y el navegador accede a ellas mediante la API de la aplicación.
Las herramientas disponibles para el modelo siguen restringidas por la integración.

## Autenticación

La aplicación instalada conserva una sesión propia bajo su carpeta privada de
datos, en `storage/.coach_runtime/auth`. No hereda la configuración ni modifica
las sesiones de otras instalaciones de Codex. No se incluyen credenciales de
ChatGPT en los instaladores, exportaciones o respaldos trasladables.
El estado devuelto a la interfaz contiene únicamente modo de autenticación,
tipo de plan y disponibilidad del modelo. No devuelve correo, identificador de
cuenta, access token ni refresh token.

**Conectar ChatGPT** abre el acceso oficial mediante el sistema operativo.
Si no puede preparar el acceso de navegador, utiliza el flujo de código de
dispositivo. La interfaz permite cancelar un acceso pendiente y desconectar su
propia sesión. Codex gestiona la persistencia y renovación de las credenciales.
La autorización del usuario sigue realizándose en la página oficial de OpenAI.
El entorno de desarrollo puede reutilizar una sesión compartida; en ese caso
la aplicación no cierra la sesión de otros clientes.

## Recuperación automática

El proceso de escritorio comprueba sus servicios locales y los reinicia en sus
puertos originales si dejan de responder. Limita los reintentos para evitar
bucles continuos. El chat también comprueba la conexión al volver a la aplicación
y al recuperar Internet. **Reparar conexión** permite reintentarlo desde la
interfaz, sin comandos ni reinstalar herramientas.

Una conexión de Codex bloqueada o cerrada se descarta y se crea de nuevo. Los
errores del catálogo de modelos se distinguen de los de autenticación. La
reparación manual no interrumpe respuestas activas ni reenvía mensajes: las
conversaciones y borradores permanecen en la base de datos.

## API privada

Todas las rutas excepto `/health` requieren `Authorization: Bearer <SOLOQ_COACH_BRIDGE_TOKEN>`. Las solicitudes POST usan `application/json`, longitud explícita y un máximo de 2 MB. Se rechazan Host externos, orígenes ajenos, redirecciones y rutas absolutas. El puente no ofrece CORS para acceso directo desde navegadores.

| Ruta | Resultado |
| --- | --- |
| `GET /health` | Identidad del servicio y versión de protocolo |
| `GET /status`, `GET /auth/status` | Conexión, autenticación ChatGPT, disponibilidad de Sol High y estado del acceso |
| `GET /usage` | Cuotas de Codex filtradas; `?force=true` fuerza su actualización |
| `GET /models` | Catálogo seguro de modelos y esfuerzos admitidos |
| `POST /auth/login` | `{method: "browser" \| "device"}`; devuelve URL y datos temporales del flujo oficial |
| `POST /turn` | Inicia un turno y devuelve NDJSON en streaming |
| `GET /runs/{run_id}` | Estado recuperable del turno sin repetir inferencia |
| `POST /runs/{run_id}/cancel` | `{}`; solicita interrupción del turno |
| `POST /league/status` | Estado del cliente local, independiente de la autenticación con ChatGPT |
| `POST /league/replays/{match_id}/{availability\|download\|watch}` | Consulta de disponibilidad y operaciones de repetición del cliente local |

`POST /turn` recibe `run_id`, `app_thread_id`, `prompt`, `model`, `effort`, `tool_callback_url` y `tool_callback_token`, además de `thread_id` opcional. La web normalmente omite `thread_id` y aporta el historial canónico de la base de datos en el prompt para evitar duplicar contexto. Los eventos son:

```json
{"type":"thread","thread_id":"id_del_proveedor"}
{"type":"delta","text":"Texto incremental"}
{"type":"tool","name":"get_coaching_context"}
{"type":"done","text":"Respuesta final","thread_id":"id_del_proveedor","usage":{"inputTokens":100}}
```

En caso de fallo se emite un evento terminal `error` con `message` seguro y `code`. Los errores del proveedor se traducen y filtran para evitar exponer contenido sensible. Los turnos activos concurrentes y los identificadores ya utilizados devuelven `409`; nunca se reintenta automáticamente una inferencia.

## Porcentaje de uso restante

`GET /usage` consulta `account/rateLimits/read`. El puente transforma `usedPercent`
en porcentaje restante y entrega cada ventana por separado, con duración y fecha
de reinicio. También admite las cuotas por identificador que devuelve el proveedor,
créditos ilimitados y límites individuales sin mezclar saldos ni identificar la cuenta.

La caché dura 45 segundos y se invalida con `account/rateLimits/updated` y al terminar
un turno. La web consulta al abrir Coach, cada minuto, después del turno y con el
botón de refresco. Si una consulta falla, la interfaz distingue el último dato
conocido de uno actual. Si falta autenticación o no existe una cuota válida, lo
indica sin mostrar un porcentaje ficticio.

El panel representa las cuotas de Codex asociadas a ChatGPT y compartidas con otros
clientes de Codex. No pretende medir todos los mensajes o modalidades de ChatGPT.
No incluye correo, identificadores de cuenta, saldo monetario ni credenciales.

## Herramientas y persistencia

### Lenguaje y referencias del coaching

Las instrucciones del puente y de cada turno piden lenguaje de jugador: decisiones
de juego, ejercicios concretos y límites comprensibles. Distinguen completar cinco
partidas de comprobar que se aplicó el ejercicio. Esta pauta también cubre las
propuestas y prevalece sobre peticiones históricas de mostrar IDs.

La pauta de redacción compartida está en `web/lib/domain/coach-language.ts`: pide
acciones de juego y frases cortas, con ejemplos de cómo evitar expresiones como
“decisión de salida” y “exposición para farmear”. Los ejercicios guardados tienen
dos o tres frases y explican qué probar y qué recordar después. Las entidades de
espacio de Markdown se muestran como espacios, sin interpretar HTML ni cambiar
enlaces o el historial almacenado. El contexto inicial del chat evita repetir estas pautas en sus datos; el
paquete exportable las conserva para su uso fuera de la app.

El paquete y las herramientas devuelven un catálogo `citations` con `id`, `label`
y `href`. El modelo cita con `[nombre legible](soloq://reference/ID_CODIFICADO)`.
El navegador resuelve esos destinos con `POST /api/coach/references`, con hasta
100 IDs por petición, contra el repositorio de la cuenta activa. Sólo las
referencias existentes son interactivas; los enlaces externos del modelo no se
ejecutan. Las etiquetas proceden de los datos guardados, no del texto del enlace
generado. Se conservan los IDs originales para las herramientas y la auditoría.

El chat reconoce también las citas antiguas sin enlaces y los IDs de objetivos
actuales. Las fichas muestran la partida, el minuto y los datos del evento, la
medición o la jugada; los objetivos muestran su ejercicio y permiten abrir el
plan. No afirman que exista una repetición descargable. No se reescribe el
historial: las referencias vuelven a resolverse al recargar. Copiar una respuesta
produce texto con etiquetas legibles, sin códigos internos. Al aplicar una
propuesta antigua se guarda su ejercicio con texto legible y se conserva la
propuesta original.

El modelo dispone de ocho herramientas: `get_coaching_context`, `list_matches`, `get_match`, `compare_recent_matches`, `get_match_evidence`, `get_conversation_memory`, `propose_goal` y `save_training_plan`. La propuesta sigue siendo una sugerencia pendiente. Cuando el jugador pide preparar o guardar su plan en el chat, la última herramienta activa uno o dos objetivos con ejercicio, habilidad, indicadores y forma de revisarlos. No requiere rellenar formularios ni pulsar Aplicar.

El guardado del plan valida todo antes de cambiar el contexto. Los objetivos y
sus propuestas se activan en una transacción con control de edición concurrente;
los reintentos no duplican objetivos. Los que se sustituyen se archivan, conservan
su historia y deben pertenecer al rol actual. Las conversaciones, copias y
preferencias siguen aisladas por cuenta. Los objetivos nuevos quedan disponibles
en Inicio, Plan y Evolución tras la respuesta, con su fecha de inicio real.
También se puede preparar un primer plan sin partidas, sin inventar estadísticas.

La herramienta se resuelve en `POST <app-url>/api/coach/tools` mediante el mismo secreto privado, con `{thread_id: app_thread_id, run_id, name, arguments}`. El backend comprueba que el turno siga activo. Los nombres, argumentos y límites se validan de nuevo en el puente. El destino debe tener exactamente el origen autorizado y la ruta indicada; no se siguen redirecciones ni se utilizan proxies para callbacks.

Al terminar, el puente guarda primero el resultado en su diario SQLite privado y después notifica `POST <app-url>/api/coach/runs/{run_id}/complete` con el estado final, texto, hilo del proveedor y uso. Si falla ese callback, la aplicación puede recuperar el resultado mediante `GET /runs/{run_id}`. El diario conserva hasta 100 resultados durante siete días, sin tokens ni prompts; un reinicio marca los turnos pendientes como interrumpidos y nunca los repite. Contiene texto de coaching privado y debe tratarse como datos personales, igual que la base de datos principal.

Los límites son un turno activo, 30 herramientas por turno, 15 minutos por respuesta, 500.000 caracteres de salida y 16 conexiones HTTP simultáneas.

## Aislamiento

El proceso Codex utiliza un directorio de trabajo vacío dentro de `.coach_runtime`, `sandbox: read-only` y aprobaciones denegadas. Se deshabilitan terminal, shell, navegador, búsqueda web, apps, plugins, MCP configurados, hooks, skills del host y agentes adicionales. El motor local de herramientas de Codex se mantiene habilitado porque es necesario para despachar las herramientas dinámicas permitidas. Todas las solicitudes de aprobación o capacidades desconocidas se rechazan desde el transporte RPC.

El entorno del proceso no recibe secretos de Riot, del servidor web, API keys ni el token del puente. `HOME` y `CODEX_HOME` mantienen sus valores originales. Sólo las rutas documentadas `sqlite_home` y `log_dir` se sitúan bajo el runtime privado. No se registra el contenido de solicitudes, respuestas del proveedor ni códigos de acceso. `.coach_runtime/` debe permanecer fuera del control de versiones y las copias públicas.

## Validación

```bash
npm test
```

Las pruebas cubren aislamiento, filtrado de cuenta, validación de herramientas, callback limitado al origen, DNS rebinding, autenticación HTTP, interrupción, idempotencia, recuperación y persistencia terminal. También verifican que las conversaciones y las copias creadas con GPT‑6.1 Sol se puedan abrir y continuar. Cada turno nuevo solicita GPT‑6.2 Sol. La actualización de títulos, objetivos y vistas de Evolución utiliza las herramientas del mismo turno.

Para comprobar la inferencia con una cuenta conectada desde desarrollo, ejecuta `node --experimental-transform-types scripts/evaluate-coach.mjs --live --workspace`. Usa datos sintéticos y la cuota de la sesión de ChatGPT.

La implementación sigue el protocolo JSON-RPC generado por la CLI instalada con `codex app-server generate-json-schema --experimental`. El binario 0.169.1 confirmó el modelo, el proveedor `openai` y el esfuerzo `high` al registrar las herramientas en un hilo efímero. La inferencia necesita una cuenta conectada con acceso al modelo. [Codex App Server](https://learn.chatgpt.com/docs/app-server) · [Configuración de Codex](https://learn.chatgpt.com/docs/config-file/config-reference)

La construcción selectiva del contexto, las métricas del turno y la comparación de consumo se describen en [la auditoría de contexto](coach-context-audit.md).
