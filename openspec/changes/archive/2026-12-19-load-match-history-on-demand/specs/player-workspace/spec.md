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

### Requirement: Actualizar al volver a SoloQ Lab

La aplicación SHALL ofrecer por perfil una opción inicialmente desactivada para comprobar novedades al recuperar el foco tras al menos un minuto de ausencia. SHALL conservar la comprobación al abrir y la actualización manual independientes de esa preferencia.

#### Scenario: Elegir el modo de actualización

- **WHEN** el jugador activa la opción y vuelve a abrir el perfil
- **THEN** se conserva su elección solo en ese perfil y se explica el intervalo mínimo

#### Scenario: Ausencia breve o ventana oculta

- **WHEN** llega el foco inicial, se cambia brevemente de ventana o el documento continúa oculto
- **THEN** no se inicia ninguna búsqueda por regreso y no se observa el juego ni otros procesos

#### Scenario: Cancelar un reintento

- **WHEN** el jugador sale de la ventana, desactiva la opción, cambia de perfil, cierra la aplicación o completa una actualización manual
- **THEN** se cancela el reintento pendiente sin transferirlo a otro perfil
