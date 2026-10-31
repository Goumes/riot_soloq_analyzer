# Repeticiones integradas en SoloQ Lab

Al abrir SoloQ Lab en el ordenador donde juegas, el acceso al cliente de League
se inicia junto con la aplicación. No requiere instalar otro programa, ejecutar
otra consola ni introducir un token. Abre League hasta ver «Jugar» y la lista de
amigos; la aplicación comprueba su estado automáticamente.

La aplicación instalada se inicia en Windows desde el acceso directo **SoloQ Lab**.
Consulta [el traslado a Windows](windows.md) para conservar los datos existentes.
El contenedor permite desarrollar la web, pero no puede acceder al cliente de LoL
de Windows mediante el loopback del contenedor.

## Ubicación del juego

La detección consulta el índice local `RiotClientInstalls.json` de Riot y las
carpetas habituales. No escanea discos ni procesos y no lee memoria del juego.
Si no encuentra League, en **Datos y conexiones → League de este ordenador**
indica la carpeta que contiene `LeagueClient.exe` y pulsa **Guardar ubicación**.
Déjala vacía para volver a la detección automática.

La ubicación se guarda en la base de datos de esta instalación y se comparte
entre todas tus cuentas de entrenamiento. Las credenciales efímeras del cliente
se leen de su `lockfile` en cada operación y permanecen dentro del módulo Python.
No se guardan en la base de datos ni se devuelven al navegador. No edites ese archivo.

## Comprobación de disponibilidad

Al abrir **Repetición y VOD**, SoloQ Lab consulta el estado del cliente. Descargar
y ver permanecen bloqueados hasta recibir una autorización explícita:

| Estado del cliente | Comportamiento |
| --- | --- |
| `download`, `retryDownload` | Permite solicitar la descarga. |
| `watch` | Permite abrir la repetición descargada. |
| `checking`, `found`, `downloading` | Consulta el estado con un límite de tiempo; acciones bloqueadas. |
| `missingOrExpired`, `incompatible` | Avisa de caducidad, retirada o parche incompatible. |
| `unsupported`, `lost`, `error` o desconocido | Bloquea las acciones y explica que no está disponible o no se ha confirmado. |

Se comprueba también si League está actualizándose, ha deshabilitado las
repeticiones o está ocupado para reproducir. Los límites locales de descarga y el
`Retry-After` de Riot se respetan. Un intento bloqueado por la comprobación no
consume una solicitud local de descarga.

La comprobación se repite antes de cada acción, aunque la interfaz la haya
consultado. Si Riot cambia el estado, no se envía la solicitud nativa de descarga.
Una solicitud aceptada no significa que haya terminado: la web sigue el estado
y habilita reproducir únicamente cuando el cliente lo confirma.

Riot indica que las repeticiones caducan al cambiar de parche y documenta sus
límites de descarga. La aplicación no reconstruye una repetición retirada desde
el JSON de análisis. [Guía oficial de repeticiones](https://support.riotgames.com/en-us/league-of-legends/gameplay/replays-faq-pro-tips).

El análisis, los objetivos, las notas y los VOD siguen accesibles aunque el `.rofl`
no esté disponible. Un `.rofl` se reproduce en League; para revisar un vídeo dentro
de la web utiliza MP4/WebM o vincula su URL. Los archivos de vídeo locales permanecen
en tu dispositivo.

## Límites internos

El navegador utiliza `/api/league/status`, `/api/league/settings` y
`/api/league/replays/{match_id}/{availability|download|watch}` del mismo origen.
El servidor obtiene el contexto de la partida almacenada en la cuenta activa;
no acepta hosts, credenciales LCU, rutas de comandos ni versiones inventadas
como parte de la solicitud de repetición.

El módulo de League comparte el runtime privado del coach, con autenticación
interna automática. No necesita que ChatGPT tenga sesión iniciada para operar.
Los endpoints LCU son locales y no tienen garantía de estabilidad para terceros.
[Documentación oficial de LCU](https://developer.riotgames.com/docs/lol#league-client-api).

Las pruebas automáticas simulan el cliente y verifican permisos, aislamiento,
seguridad y transiciones. La descarga final de una partida elegible requiere
League instalado, una sesión válida y una repetición que Riot siga ofreciendo.
