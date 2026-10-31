# Repeticiones: aplicación web y companion local

La web solicita la descarga de una partida concreta al cliente de League abierto
en tu ordenador y puede pedirle que la reproduzca. La descarga se guarda en el
directorio de repeticiones configurado en League; la reproducción se abre en
League. Un `.rofl` contiene los datos necesarios para reconstruir la partida y no
es un vídeo que pueda reproducirse con `<video>`. Para ver una revisión dentro de
la web, utiliza un VOD o un Highlight en vídeo, por ejemplo WebM.

Riot documenta el flujo de descarga y reproducción desde el historial y la
caducidad de las repeticiones al cambiar de parche. Conviene conservar los momentos
importantes como vídeo. [Guía oficial de repeticiones](https://support.riotgames.com/en-us/league-of-legends/gameplay/replays-faq-pro-tips/).

A fecha de revisión, **29 de octubre de 2026**, las notas del parche 26.21 anuncian
un límite de **10 descargas por hora**, manteniendo el acceso a repeticiones
propias y de otros jugadores elegibles. Este anuncio es posterior a los cambios
anunciados inicialmente en 26.20. El companion respeta un límite local conservador
de diez solicitudes por hora, además del límite que aplique el cliente.
[Notas oficiales de 26.21](https://www.leagueoflegends.com/en-ph/news/game-updates/league-of-legends-patch-26-21-notes/).

## Instalación en el ordenador donde juegas

No ejecutes el companion en un servidor remoto: necesita el cliente de League de
**tu ordenador**. Requiere Python >=3.12. Con el proyecto preparado mediante `npm run setup`,
desde la raíz del repositorio:

```bash
npm run companion
```

Si utilizas el ZIP descargable desde la interfaz, extrae sus archivos e instala
con `python -m pip install -r requirements.txt`; después ejecuta
`python -m riot_companion --origin http://127.0.0.1:5173`. Su archivo de requisitos
se genera automáticamente a partir de las dependencias del proyecto.

1. Abre League of Legends hasta ver «Jugar» y la lista de amigos, con sesión en
   la región de la partida. Tener solo Riot Client abierto no basta.
2. Ejecuta el comando anterior en tu ordenador.
3. Copia el token mostrado en esa consola en los ajustes de repeticiones de la web.
4. Utiliza `http://127.0.0.1:8766` como dirección del companion.
5. Abre una partida y solicita su descarga; consulta su estado y después ábrela en League.

La web requiere Companion **1.1.0 o posterior** para comprobar la disponibilidad
antes de habilitar los botones. Si conservas una versión anterior, descarga el
ZIP actualizado desde «Datos y conexiones», sustituye sus archivos y reinicia el
Companion con los mismos argumentos (`--origin`, `--league-dir` si lo utilizas).
Vuelve a enlazarlo con el nuevo token. Las dependencias no han cambiado.

El token cambia cada vez que arranca el companion. Es un secreto de emparejamiento
local diferente a la clave de Riot API. No compartas el token, el contenido del
lockfile ni capturas de la consola que muestren secretos. El companion no envía
esas credenciales al servidor de la aplicación.

Para una web alojada, permite **su origen exacto**. Se admite repetir `--origin`
para autorizar varias instalaciones específicas. No se admiten comodines:

```bash
python -m riot_companion --origin https://tu-coach.example.com
```

Los orígenes por defecto son solamente `http://localhost:5173` y
`http://127.0.0.1:5173`. Al especificar `--origin` se sustituyen esos valores.
`--port` permite cambiar el puerto; el servidor siempre escucha exclusivamente en
`127.0.0.1`.

## Detección del cliente

Primero se consultan las instalaciones registradas por Riot en
`%ProgramData%\Riot Games\RiotClientInstalls.json` (Windows) o
`/Users/Shared/Riot Games/RiotClientInstalls.json` (macOS). Así se detectan también
instalaciones en otras unidades o carpetas. Solo se consideran las entradas de
League; las de Riot Client y otros juegos se descartan. Si el índice no está
disponible o está incompleto, se comprueban las ubicaciones habituales:

- Windows: `C:\Riot Games\League of Legends\lockfile`, `D:\Riot Games\League of Legends\lockfile`
  y directorios de Riot Games bajo Program Files y LocalAppData.
- macOS: `/Applications/League of Legends.app/Contents/LoL/lockfile` y su
  equivalente dentro de `~/Applications`.
- Linux: rutas convencionales de Wine y Lutris. Esto solo facilita la detección
  técnica; Riot no proporciona soporte oficial del juego para Linux. Utiliza el
  companion en Windows/macOS donde tengas un cliente compatible funcionando.

La detección solo lee archivos locales de instalación. No escanea procesos ni
discos, no lee memoria del juego ni ejecuta comandos del sistema.

Para una instalación diferente, utiliza una ruta explícita:

```powershell
python -m riot_companion --lockfile "E:\Juegos\League of Legends\lockfile" --origin http://localhost:5173
```

O indica la carpeta que contiene `LeagueClient.exe` (conserva el `--origin` que
ya utilizas para acceder a la web):

```powershell
python -m riot_companion --league-dir "E:\Juegos\League of Legends" --origin http://127.0.0.1:5173
```

El archivo `lockfile` lo crea League mientras su cliente está abierto; no lo
crees ni lo edites. La web diferencia «LoL conectado» de «LoL sin detectar»:
tener el Companion enlazado solo confirma la conexión con ese servicio. Si
ves el segundo estado, comprueba que el Companion corre en Windows/macOS en tu
PC, no dentro de WSL, Docker o un servidor remoto, y revisa la carpeta de League.
Tras reiniciar el Companion, vuelve a enlazarlo con el token de la nueva consola.

```bash
python -m riot_companion --league-dir '/Applications/League of Legends.app/Contents/LoL'
```

También se admite `LEAGUE_LOCKFILE`. Precedencia: `--lockfile`, variable de
entorno, `--league-dir`, índice de Riot y ubicaciones conocidas. Una ruta explícita errónea se
comunica como error; no se cambia silenciosamente a otra instalación. Las
credenciales se vuelven a leer en cada petición para admitir reinicios del cliente.

Opcionalmente, `RIOT_COMPANION_TOKEN` establece un token persistente de 32 a 256
caracteres alfanuméricos, guion o guion bajo, generado aleatoriamente por ti. No lo
incluyas en el código ni en archivos versionados.

## Navegadores y límites de la integración

Una web alojada necesita contactar con un servicio en loopback. El navegador puede
pedir permiso para acceder a la red local o bloquearlo según su política, su
versión, el contexto de seguridad o la configuración de la organización. El
companion responde a preflight CORS y a la cabecera de Private Network Access
únicamente para los orígenes autorizados; **CORS no puede saltarse los permisos del
navegador ni garantiza acceso desde una web HTTPS**.

Si el navegador bloquea la conexión, utiliza la aplicación web en local en ese
mismo ordenador y autoriza su origen, o usa directamente el historial del cliente
para descargar/ver la partida. No es necesario desactivar protecciones del
navegador. Desde otro ordenador o desde un contenedor remoto, `127.0.0.1` no es el
PC donde está abierto League.

La League Client API (LCU) es local y **Riot no ofrece soporte oficial ni
estabilidad contractual para aplicaciones externas**. Los endpoints pueden cambiar;
un error del cliente se muestra como tal, sin presentar una descarga ficticia.
Debes registrar en el Developer Portal el uso que hagas de LCU antes de distribuir
públicamente un producto, tal como indica Riot.
[Documentación oficial de League Client API](https://developer.riotgames.com/docs/lol#league-client-api).

El Replay API oficial, disponible en el puerto 2999 cuando se habilita, controla
cámaras, reproducción y grabación de una repetición ya abierta. Es una API distinta
a LCU y no equivale a un servicio público de descarga de `.rofl`. Este companion
no modifica `game.cfg`, no habilita esa API y no interviene en partidas en curso.
[Documentación oficial de Replay API](https://developer.riotgames.com/docs/lol#replay-api).

No se puede confirmar desde un servidor sin League que el cliente actual acepte
una descarga real. Las pruebas automatizadas verifican el contrato HTTP, la
seguridad y las respuestas LCU simuladas; la descarga/apertura final debe
comprobarse con el cliente instalado y una partida elegible del parche vigente.

## Contrato HTTP v1

URL base por defecto: `http://127.0.0.1:8766`.

| Método y ruta | Autenticación | Resultado |
| --- | --- | --- |
| `GET /health` | Pública | Servicio, versión y versión de protocolo; no estado de League. |
| `GET /status` | Token | `connected`, región del cliente y capacidades o error explicativo. |
| `GET /replays/{match_id}` | Token | Metadatos filtrados, estado y progreso. |
| `POST /replays/{match_id}/availability` | Token | Comprueba disponibilidad, con contexto opcional; HTTP 200 incluso si está caducada. |
| `POST /replays/{match_id}/download` | Token | Solicitud de descarga al cliente; HTTP 202. |
| `POST /replays/{match_id}/watch` | Token | Solicitud de apertura en League; HTTP 202. |
| `OPTIONS` | Origen autorizado | Preflight de GET/POST; no realiza acciones. |

Usa `Authorization: Bearer <token>`. El token no se admite en la URL. Los POST
requieren `Content-Type: application/json` y un cuerpo con longitud conocida,
máximo 4096 bytes. No se utilizan cookies. Los orígenes de navegador se comparan
exactamente y las peticiones también validan `Host` contra el loopback local para
impedir DNS rebinding. Herramientas nativas sin `Origin` siguen necesitando token.

`match_id` admite `EUW1_1234567890` o `1234567890`. Se valida un entero positivo
uint64 y, si hay prefijo, la región se contrasta con el cliente antes de operar.
Se recomienda usar siempre el ID completo exportado: los game IDs numéricos no
identifican globalmente una región.

### Comprobar disponibilidad y descargar

Al abrir «Repetición y VOD», la web consulta automáticamente la disponibilidad.
Descargar y reproducir permanecen deshabilitados hasta recibir un permiso
explícito del cliente. La capacidad `replay_availability: true` en `/health`
identifica un Companion con esta protección; una versión antigua muestra un
aviso de actualización y no habilita las acciones.

El Companion interpreta los mismos estados que utiliza el botón del cliente:
`download` y `retryDownload` permiten solicitar una descarga; `watch` permite
abrirla. `checking`, `found` y `downloading` mantienen los botones bloqueados
y se consultan de nuevo, con un máximo de 90 comprobaciones. `missingOrExpired`,
`incompatible`, `unsupported`, `lost`, `error` y los estados desconocidos no
permiten descargar. Se muestra el motivo y siguen disponibles estadísticas,
notas y VOD. No se deduce la disponibilidad de una antigüedad fija ni de la
versión más reciente de Data Dragon: decide el cliente que tienes abierto.

También se comprueba `/lol-replays/v1/configuration`: una actualización de League,
repeticiones deshabilitadas o un cliente ocupado pueden bloquear las acciones.
Los límites locales y el `Retry-After` de Riot impiden reintentar descargas durante
su espera. La comprobación previa no consume una solicitud de descarga.

Antes de cada descarga o reproducción, el Companion **vuelve a comprobar** estos
permisos, aunque la web ya los haya consultado. Un cambio de estado de Riot
bloquea la operación con un error explícito y sin enviar el POST nativo de descarga.

El cuerpo de descarga puede ser `{}`. Para partidas importadas que todavía no
estén en la caché del cliente, incluye su versión y cola del JSON original:

```json
{
  "game_version": "16.21.1.1234",
  "queue_id": 420,
  "game_end": 1793200000000
}
```

El mismo cuerpo se admite en `/availability`. `game_end` es opcional y se expresa
en milisegundos Unix. Solo si faltan los metadatos locales, el Companion los
prepara con ese contexto y vuelve a consultar al cliente. No sobrescribe un
estado caducado conocido, no reconstruye la repetición ni inventa campos ausentes.
`watch` solo acepta `{}`.

Un 202 confirma que **el cliente aceptó la solicitud**, no que el archivo ya se
haya descargado o que el proceso de reproducción haya arrancado. Consulta el
estado cada dos segundos mientras el estado sea `checking` o `downloading`, con
un límite de tiempo y opción de reintentar manualmente. Evita descargas masivas.

Ejemplo de respuesta de estado:

```json
{
  "match_id": "EUW1_1234567890",
  "game_id": "1234567890",
  "state": "watch",
  "download_progress": 100,
  "download_percent": 100,
  "game_version": null,
  "error_code": null,
  "downloaded": true,
  "can_watch": true,
  "can_download": false,
  "availability": "downloaded",
  "availability_label": "Lista para ver",
  "message": "La repetición está descargada y el cliente permite abrirla.",
  "should_poll": false,
  "retry_after_seconds": 0
}
```

El progreso numérico conserva el porcentaje del cliente, entre 0 y 100. `null`
indica que el cliente no facilitó un valor válido. No se inventa el progreso a
partir del tiempo transcurrido. La versión suele no venir en estos metadatos;
continúa estando disponible en el JSON de análisis.

Estados comunes del cliente: `checking`, `found`, `download`, `downloading`,
`watch`, `incompatible`, `missingOrExpired`, `retryDownload`, `lost`, `unsupported`
y `error`. Se conserva el estado recibido; un estado desconocido no habilita
reproducción automáticamente.

Ejemplo de error:

```json
{
  "error": {
    "code": "region_mismatch",
    "message": "La región de la partida no coincide con la cuenta abierta en el cliente."
  }
}
```

| HTTP | Situaciones relevantes |
| --- | --- |
| 400 | Match ID, cuerpo JSON o contexto inválidos. |
| 401 | Falta token o no coincide. |
| 403 | Origen/Host rechazado. |
| 404 | Repetición no disponible en el cliente o ruta inexistente. |
| 409 | Región distinta, desconocida o cliente ocupado. |
| 413 / 415 | Cuerpo excesivo o Content-Type incorrecto. |
| 429 | Límite de Riot/local o acción duplicada; consultar `Retry-After`. |
| 502 / 503 | Respuesta no válida, cliente cerrado/inaccesible o timeout. |

`GET /status` devuelve HTTP 200 con `connected: false` y un error cuando el cliente
no está disponible; así la interfaz distingue companion accesible de League
cerrado. Los cuerpos de error originales de LCU, contraseñas y rutas personales no
se incluyen en las respuestas.

## Comprobación

```bash
python -m unittest discover -s tests -p test_companion.py -v
ruff check riot_companion tests/test_companion.py
```

La prueba real de aceptación consiste en abrir League, emparejar la web, comprobar
la región, descargar **una** partida elegible, esperar al estado `watch` y pedir su
apertura. Repite la comprobación de errores con el cliente cerrado y con una
partida del parche anterior. Los intentos fallidos también cuentan dentro del
límite local conservador; reiniciar el companion no elimina los límites de Riot.
