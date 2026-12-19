## ADDED Requirements

### Requirement: Historial local y ampliación explícita

La aplicación SHALL presentar los datos locales sin esperar a Riot y mostrar el estado de la actualización del perfil activo. SHALL distinguir entre navegar por lo guardado, buscar novedades y ampliar el historial remoto. Informará de los límites de cobertura y permitirá solicitar el siguiente lote sin perder filtros, selección ni posición.

#### Scenario: Arranque con o sin red

- **WHEN** se abre un perfil con historial guardado y la comprobación de novedades tarda, falla o no hay conexión
- **THEN** el jugador puede consultar el historial y el plan locales, conoce la última actualización confirmada o su ausencia y puede reintentar sin perder datos

#### Scenario: Nuevas partidas disponibles

- **WHEN** se guardan partidas nuevas al abrir o actualizar
- **THEN** el perfil muestra cuántas se incorporaron, actualiza el progreso local y permite revisar la selección con el Coach a petición
- **AND** la descarga no envía mensajes, modifica el plan ni consume turnos del Coach

#### Scenario: Buscar fuera de lo guardado

- **WHEN** se recorre el historial, se aplica un filtro o se consulta un periodo anterior a la cobertura local
- **THEN** las coincidencias locales se muestran sin consultar Riot y se ofrece cargar hasta 50 partidas anteriores si procede
- **AND** se distingue una búsqueda sin coincidencias en lo guardado de una búsqueda con historial agotado o limitado por el servicio

#### Scenario: Cambio de cuenta durante una actualización

- **WHEN** una actualización termina tras cambiar de perfil
- **THEN** sus partidas, contadores y propuesta de revisión solo aparecen en el perfil de origen y el cambio de perfil no inicia otra descarga
