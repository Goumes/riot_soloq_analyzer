# Arquitectura de SoloQ Lab

## Procesos y responsabilidades

El lanzador de Windows prepara e inicia toda la aplicación. `npm start` supervisa
la web y un único runtime interno de Python, que contiene el coach y el módulo de
League. Si un proceso falla, se detiene el otro; el cierre incluye sus procesos
hijos. No hay servidor independiente de repeticiones ni emparejamiento del navegador.

La web conserva los datos canónicos. Codex recibe solo el contexto seleccionado
para cada turno. `league_client` mantiene las credenciales LCU dentro de Python:
el navegador usa `/api/league/*` del mismo origen y el servidor llama al runtime con
su secreto privado, generado durante la instalación y nunca expuesto a la interfaz.
Los contextos de repetición se construyen a partir de la partida de la cuenta activa,
no de datos suministrados por el navegador. La carpeta de League se persiste como
configuración de instalación, compartida entre los entrenamientos.

## Capas de la web

- `lib/domain/`: contratos y validación Zod, normalización de importaciones y
  cálculos sobre partidas. No depende de React ni del transporte HTTP.
- `lib/server/`: casos de uso, repositorios SQL/objetos y adaptadores para Riot y
  el coach. Los servicios reciben sus dependencias para permitir pruebas aisladas.
- `app/api/`: entrada HTTP que valida solicitudes y delega los casos de uso.
- `lib/client/`: contratos HTTP de la aplicación desde el navegador.
- `components/soloq/`: vistas, interacción y estado de presentación. Los límites
  de uso tienen su propio componente y contrato; no se calculan desde tokens de chat.
- `db/` y `drizzle/`: esquema y evolución de la persistencia.

El backend mantiene separados el chat, sus recursos/contexto, la persistencia y
el adaptador del proveedor. La actualización de Riot tiene su propio flujo
incremental y normalizador; la importación y el refresco producen el mismo dominio.

## Cuentas y entrenamientos

Cada cuenta de Riot tiene un perfil de entrenamiento, identificado por UUID (el
perfil original usa `default`) y único por PUUID y plataforma. `profiles` conserva
su nombre y rol; el contexto del jugador mantiene ese rol sincronizado. El cliente
guarda la selección de cada pestaña en `sessionStorage` y envía `X-SoloQ-Profile` en cada solicitud,
incluido el streaming. Cambiar de cuenta recarga la interfaz para renovar todo su
estado. La selección es independiente en cada pestaña.

Los repositorios reciben el perfil al construirse. Partidas, notas, sesiones,
trabajos de refresco y tablas de chat usan claves y relaciones compuestas por
`profile_id` e identificador, permitiendo que dos cuentas compartan una misma
partida sin sobrescribirla. Las consultas y exportaciones se limitan al perfil;
los objetos nuevos se guardan bajo `profiles/<id>/`. Los objetos anteriores se
siguen leyendo a través de sus claves originales. El alta de cuenta y su
importación se confirman en una misma transacción SQL.

La clave personal de Riot procede exclusivamente de `RIOT_API_KEY` en el servidor;
no hay almacenamiento SQL, cifrado ni renovación de claves. La espera por límite de
peticiones y el catálogo estático se guardan en el ámbito compartido `global`.
ChatGPT mantiene una autenticación y
cuota comunes. Los callbacks autenticados del puente resuelven el perfil mediante
el hilo y turno persistidos, aunque el navegador ya haya seleccionado otra cuenta.
Los identificadores ambiguos se rechazan antes de acceder al contexto.

El PUUID de Riot está cifrado por proyecto y puede cambiar al sustituir una clave
de desarrollo por la clave personal de otro proyecto. Antes de refrescar con una
clave nueva se resuelve el Riot ID y se verifica el nuevo PUUID contra la posición
del jugador en una partida histórica. La vinculación de `profiles`, el jugador y
una huella SHA-256 de la clave se confirman en una transacción. La huella evita
consultas repetidas y no permite autenticarse en Riot. `previous_puuids` conserva
la trazabilidad para importar respaldos anteriores y detectar cuentas duplicadas.
Los JSON históricos y las instantáneas del coach mantienen sus evidencias originales;
no se reescriben partidas, conversaciones, notas ni objetivos para cambiar la clave.

El rol del contexto determina las métricas, la selección automática de partidas
para coaching y la recuperación de timelines. No se presupone el rol ADC en esos
flujos.

El menú de cuentas forma parte del perfil de la barra lateral y permite añadir,
editar y seleccionar entrenamientos con ratón o teclado. La selección más reciente
se guarda en `global` para nuevas sesiones; las pestañas existentes mantienen su
propia cuenta. Los callbacks del coach siguen resolviendo el propietario del turno.

`WorkspaceStore` conserva filtros, preferencias y borradores, con validación por
campo y entradas SQL `workspace:<campo>` separadas para cada perfil. Las escrituras
se agrupan con espera corta y conservan los cambios más nuevos durante peticiones
en curso. El cambio de cuenta espera el guardado y se cancela ante un error. La
interfaz muestra el estado y permite reintentar. Las exportaciones completas incluyen
`web_workspace`; restaurar respeta los cambios que ya existan en el destino.

Las imágenes de campeón dependen del perfil o de sus partidas. La versión de Data
Dragon se consulta al catálogo público de Riot, eligiendo la correspondiente al
parche cuando está disponible. Sin conexión se muestran iniciales e identificadores
de objetos en lugar de depender de una versión fija.

## Coaching consistente

Cada turno guarda primero el mensaje del jugador, una respuesta pendiente y una
instantánea de contexto. Un bloqueo e identificadores de solicitud evitan ejecutar
dos inferencias para el mismo envío. El streaming actualiza la interfaz y la
respuesta final se confirma en la base de datos.

El puente registra el resultado terminal antes de notificarlo a la web. Si la
conexión se corta, la aplicación consulta ese resultado sin repetir la inferencia.
Las propuestas de objetivo requieren aceptación explícita del jugador.

Las cuotas se consultan mediante `account/rateLimits/read`, se filtran en el puente
y se validan otra vez en la web. Cada ventana conserva su propio reinicio. La caché
se invalida con las notificaciones del proveedor y al terminar un turno; no se
persisten cuotas como si fueran datos históricos del jugador.

## Persistencia y migraciones

SQL contiene partidas indexadas, objetivos, anotaciones, sesiones, hilos, mensajes
y propuestas. Los objetos R2 contienen JSON detallado y las instantáneas de contexto.
Ambos viven bajo `web/.wrangler/state/` en la instalación local.

Las migraciones se aplican en orden y registran una huella SHA-256. Al adoptar una
instalación anterior se comprueba el esquema completo antes de registrar las
migraciones existentes. Un esquema parcial o una migración alterada detiene el
arranque para evitar cambios silenciosos.

La adopción de esquemas anteriores se limita a migraciones iniciales que sólo
crean tablas e índices. Las migraciones que transforman datos se ejecutan siempre
cuando están pendientes. La migración de perfiles conserva todas las filas y
claves de objetos anteriores en `default`, y traslada sólo la configuración común
a `global`.

El diario del puente está en `.coach_runtime/`; no reemplaza la base de datos. La
exportación de la interfaz es el formato portable de información del jugador.
Las migraciones y fixtures de prueba son los únicos JSON/SQL de trabajo que deben
versionarse; los datos personales, credenciales y compilaciones quedan excluidos.

## Configuración y distribución

`pyproject.toml` declara los dos paquetes Python activos y sus dependencias.
`web/package-lock.json` fija el árbol JavaScript. Los ejecutores del repositorio
usan estas dependencias locales; no requieren herramientas de un plugin externo.

La distribución de Windows utiliza Electron con Chromium y Node incluidos,
un runtime Python congelado con PyInstaller y binarios nativos de Codex y workerd.
El servidor utiliza su propio Node oficial incluido, fijado por versión y SHA-256;
no utiliza el modo Node de Electron ni depende del PATH del usuario.
El instalador NSIS tiene identidad estable `com.goumes.soloqlab`. Solo el código y
las dependencias inmutables se instalan con el programa. La base, objetos,
configuración, diario y copias viven en `%APPDATA%/SoloQ Lab/storage` y sobreviven
a reinstalaciones y actualizaciones. El usuario único se protege con el bloqueo
de instancia de Electron.

El proceso principal arranca los servicios, selecciona puertos libres, aplica las
migraciones después de una copia consistente y carga la web en una ventana aislada.
El renderer no tiene Node ni acceso genérico a IPC: el preload expone cinco
operaciones concretas y se valida su emisor y frame. Los secretos no se devuelven.
Las rutas de configuración y estado se inyectan en los ejecutores desde el
runtime de escritorio; el desarrollo mantiene sus rutas originales.

La configuración de Riot y la importación inicial se realizan desde la interfaz.
La importación rehúsa sobrescribir una instalación con cuentas o borradores y
mantiene intacta la fuente. Se trasladan todas las cuentas y objetos; los caches,
logs y credenciales de ChatGPT del ordenador anterior no se importan.

GitHub Actions construye, instala y prueba el instalador en Windows sin runtimes
de desarrollo en PATH. Reinstala y verifica la persistencia antes de publicar la
release. [Versionado y distribución](releases.md).

`npm run package:windows` genera un traslado privado bajo `backups/`, con código,
configuración local y instantáneas SQLite coherentes junto a sus objetos. Excluye
credenciales de ChatGPT, Git, dependencias instaladas, logs y compilaciones. Nunca
se publica en los recursos de la web ni se versiona. La aplicación debe estar detenida.

## Verificación

Las pruebas de dominio verifican normalización y cálculos; las de repositorio y
servicio verifican persistencia, recuperación, límites y contratos. Las pruebas
HTTP del runtime y del módulo de League cubren autenticación y aislamiento. Playwright verifica
historial, detalle, coach y cuotas, incluyendo la presentación móvil. Por defecto
arranca su propia web en el puerto 5174, aplica las migraciones a un estado temporal
e importa cinco partidas sintéticas con evidencias válidas. El proveedor se simula;
la configuración y los datos personales de la instalación no se usan en esas pruebas.
El proceso de pruebas detiene su web y elimina su estado al terminar.
También usa su propio registro de servicios locales para convivir con la
instalación activa. Al compilar se retiran las copias de `.dev.vars` o `.env` que
genere el empaquetador: el arranque lee únicamente la configuración privada original.

Las llamadas reales de inferencia o descargas LCU se reservan para comprobar una
integración concreta; la suite habitual no consume la cuota de ChatGPT ni necesita
League abierto.
