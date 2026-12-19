## ADDED Requirements

### Requirement: Historial local y ampliación explícita

La aplicación SHALL presentar los datos locales sin esperar a Riot y mostrar el estado de la actualización del perfil activo. SHALL distinguir entre navegar por lo guardado, buscar novedades y ampliar el historial remoto. Informará de los límites de cobertura y permitirá solicitar el siguiente lote sin perder filtros, selección ni posición.

#### Scenario: Arranque con o sin red

- **WHEN** se abre un perfil con historial guardado y la comprobación de novedades tarda, falla o no hay conexión
- **THEN** el jugador puede consultar el historial y el plan locales, conoce la última actualización confirmada o su ausencia y puede reintentar sin perder datos

#### Scenario: Nuevas partidas disponibles

- **WHEN** se guardan partidas nuevas al abrir o actualizar
- **THEN** el historial del perfil identifica las partidas incorporadas, su recuento y la cobertura confirmada, y permite abrirlas sin volver a descargarlas
- **AND** la descarga no envía mensajes, modifica el plan ni consume turnos del Coach

#### Scenario: Buscar fuera de lo guardado

- **WHEN** se recorre el historial, se aplica un filtro o se consulta un periodo anterior a la cobertura local
- **THEN** las coincidencias locales se muestran sin consultar Riot y se ofrece cargar hasta 50 partidas anteriores si procede
- **AND** se distingue una búsqueda sin coincidencias en lo guardado de una búsqueda con historial agotado o limitado por el servicio

#### Scenario: Cambio de cuenta durante una actualización

- **WHEN** una actualización termina tras cambiar de perfil
- **THEN** sus partidas, contadores y cobertura solo aparecen en el perfil de origen y el cambio de perfil no inicia otra descarga

### Requirement: Elección de detección pospartida en Windows

El jugador SHALL poder activar o desactivar por perfil la detección pospartida mientras SoloQ Lab está abierto. La opción SHALL empezar desactivada y ser independiente de la comprobación al abrir. La actualización manual SHALL seguir disponible cuando el detector no esté activo o falle.

#### Scenario: Elegir el modo de actualización

- **WHEN** el jugador activa la detección y vuelve a abrir el perfil
- **THEN** se conserva la preferencia solo para ese perfil y puede consultar su estado y actualizar manualmente sin activar otro servicio

#### Scenario: Dejar de escuchar

- **WHEN** el jugador desactiva la opción, cambia de perfil o cierra la aplicación antes de un reintento
- **THEN** cesan la escucha y los intentos pendientes del perfil anterior sin transferir el aviso al nuevo perfil

#### Scenario: Señal no disponible

- **WHEN** el equipo no admite la detección o la escucha falla
- **THEN** se explica que no se está detectando el fin de partida y se ofrece actualizar manualmente sin exigir permisos elevados
