# Coach integrado con tu cuenta de ChatGPT

SoloQ Lab conecta con el `codex app-server` instalado en tu equipo mediante un pequeño servicio Python. El puente usa la autenticación normal de Codex con ChatGPT, selecciona exactamente `gpt-6.1-sol` y esfuerzo `high`, y comprueba su disponibilidad en tu cuenta. No acepta una API key como sustituto ni cambia de modelo silenciosamente.

La base de datos de SoloQ Lab conserva las conversaciones, objetivos, contexto, propuestas y evidencias. Cada solicitud recibe el contexto seleccionado desde esa base de datos. Las sesiones del proveedor son efímeras: no importan ni modifican conversaciones existentes de ChatGPT. El uso está sujeto a la disponibilidad y los límites de tu cuenta.

## Arranque

Necesitas Python 3.12 o posterior y la CLI de Codex en `PATH`. La integración se ha verificado con `codex-cli 0.162.0-alpha.17.2`. No tiene dependencias Python adicionales.

Desde la raíz del proyecto, `npm run setup` prepara la instalación y `npm start`
inicia juntos la web y el puente. `npm run coach:login` conecta tu cuenta mediante
Codex cuando sea necesario. La configuración privada se carga desde `web/.dev.vars`.

Para depurar solamente el puente, usa el Python del entorno virtual:

```bash
.venv/bin/python scripts/run_coach.py
```

Para una instalación manual, configura un secreto aleatorio de al menos 32 caracteres en `SOLOQ_COACH_BRIDGE_TOKEN`. El servidor web debe disponer del mismo valor. No lo incluyas en JavaScript del navegador, un repositorio ni la línea de argumentos.

```bash
python -m coach_bridge --app-url http://127.0.0.1:5173 --runtime .coach_runtime --port 8767
```

La opción `--app-url` debe coincidir con el origen que puede alcanzar el puente y con `SOLOQ_COACH_APP_URL` en el servidor web. En un despliegue privado puede ser HTTPS; HTTP sólo se admite en loopback. La web necesita acceso al puerto local 8767. Una web alojada en otro servidor no puede alcanzar automáticamente el loopback de tu ordenador: ambos servicios deben ejecutarse juntos o disponer de una conexión privada configurada.

El puente escucha únicamente en `127.0.0.1`. No lo expongas como puerto público. En entornos con restricciones de sockets, el proceso necesita permiso de ejecución local fuera del sandbox de desarrollo. Las herramientas disponibles para el modelo siguen restringidas por la propia integración.

## Autenticación

La sesión existente de `codex login` se reutiliza sin leer, copiar ni exponer `auth.json`. El estado devuelto a la aplicación contiene únicamente modo de autenticación, tipo de plan y disponibilidad del modelo. Nunca devuelve correo, identificador de cuenta, access token ni refresh token.

Si es necesario, la interfaz permite iniciar el flujo oficial de navegador o dispositivo mediante `account/login/start`. Los códigos temporales se devuelven exclusivamente al flujo de inicio de sesión. El cierre de sesión global no se ejecuta desde la aplicación porque también afectaría a otros clientes de Codex: `POST /auth/logout` responde `409 shared_auth` e indica cómo ejecutar `codex logout` de forma explícita.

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

El modelo sólo dispone de seis herramientas: `get_coaching_context`, `list_matches`, `get_match`, `compare_recent_matches`, `get_match_evidence` y `propose_goal`. La última crea una propuesta que el jugador debe aceptar antes de activar un objetivo.

La herramienta se resuelve en `POST <app-url>/api/coach/tools` mediante el mismo secreto privado, con `{thread_id: app_thread_id, run_id, name, arguments}`. El backend comprueba que el turno siga activo. Los nombres, argumentos y límites se validan de nuevo en el puente. El destino debe tener exactamente el origen autorizado y la ruta indicada; no se siguen redirecciones ni se utilizan proxies para callbacks.

Al terminar, el puente guarda primero el resultado en su diario SQLite privado y después notifica `POST <app-url>/api/coach/runs/{run_id}/complete` con el estado final, texto, hilo del proveedor y uso. Si falla ese callback, la aplicación puede recuperar el resultado mediante `GET /runs/{run_id}`. El diario conserva hasta 100 resultados durante siete días, sin tokens ni prompts; un reinicio marca los turnos pendientes como interrumpidos y nunca los repite. Contiene texto de coaching privado y debe tratarse como datos personales, igual que la base de datos principal.

Los límites son un turno activo, 30 herramientas por turno, 15 minutos por respuesta, 500.000 caracteres de salida y 16 conexiones HTTP simultáneas.

## Aislamiento

El proceso Codex utiliza un directorio de trabajo vacío dentro de `.coach_runtime`, `sandbox: read-only` y aprobaciones denegadas. Se deshabilitan terminal, shell, navegador, búsqueda web, apps, plugins, MCP configurados, hooks, skills del host y agentes adicionales. El motor local de herramientas de Codex se mantiene habilitado porque es necesario para despachar las seis herramientas dinámicas. Todas las solicitudes de aprobación o capacidades desconocidas se rechazan desde el transporte RPC.

El entorno del proceso no recibe secretos de Riot, del servidor web, API keys ni el token del puente. `HOME` y `CODEX_HOME` mantienen sus valores originales. Sólo las rutas documentadas `sqlite_home` y `log_dir` se sitúan bajo el runtime privado. No se registra el contenido de solicitudes, respuestas del proveedor ni códigos de acceso. `.coach_runtime/` debe permanecer fuera del control de versiones y las copias públicas.

## Validación

```bash
npm test
```

Las pruebas cubren aislamiento, filtrado de cuenta, validación de herramientas, callback limitado al origen, DNS rebinding, autenticación HTTP, interrupción, idempotencia, recuperación y persistencia terminal. Además se realizó una inferencia real autenticada con ChatGPT, `gpt-6.1-sol` y `high`, que consultó correctamente una herramienta dinámica y recibió el resultado de la aplicación.

La implementación sigue el protocolo JSON-RPC generado por la CLI instalada con `codex app-server generate-json-schema --experimental`. Referencias oficiales: [Codex App Server](https://learn.chatgpt.com/docs/app-server) y [configuración de Codex](https://learn.chatgpt.com/docs/config-file/config-reference).
