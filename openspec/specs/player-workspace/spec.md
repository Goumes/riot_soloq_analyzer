## Purpose

Ofrecer un espacio web de entrenamiento donde el jugador pueda consultar sus partidas, revisar decisiones y retomar el trabajo de cada perfil.

## Requirements

### Requirement: Espacio y preferencias por perfil

El espacio web SHALL mostrar el perfil activo y guardar sus filtros, selecciones de entrenamiento y borradores en ese perfil.

#### Scenario: Recuperar preferencias y borradores

- **WHEN** el jugador guarda filtros o edita una revisión, cambia de perfil y vuelve al perfil original
- **THEN** el espacio recupera sus preferencias y su borrador sin aplicarlos al otro perfil.

#### Scenario: Reintentar una escritura pendiente

- **WHEN** falla el guardado de un borrador antes de cambiar de perfil
- **THEN** el espacio informa del fallo, conserva el borrador y permite reintentar antes de completar el cambio.

### Requirement: Historial navegable y estados de carga

El espacio web SHALL permitir buscar por campeón, rival o identificador, filtrar el historial, abrir el detalle de una partida y recuperar la navegación del navegador. La interfaz SHALL ofrecer acciones para continuar si faltan datos o falla la carga.

#### Scenario: Abrir una decisión y volver al historial

- **WHEN** el jugador abre el detalle de una partida desde el historial o desde una decisión que señala su pestaña y minuto
- **THEN** el detalle conserva el contexto de revisión en la URL y Atrás recupera la vista anterior.

#### Scenario: Historial vacío

- **WHEN** el perfil aún no tiene partidas
- **THEN** el espacio ofrece dar de alta una cuenta, importar datos o actualizar el historial según el estado de la cuenta.

#### Scenario: Carga inicial fallida

- **WHEN** falla la carga inicial del espacio
- **THEN** el espacio presenta el error y una acción para reintentar.

### Requirement: Navegación móvil y foco en diálogos

La navegación principal SHALL permitir llegar al historial en pantallas estrechas. En los diálogos de selección de perfil y revisión de partida el foco SHALL permanecer en el diálogo activo y volver al control de origen cuando corresponda.

#### Scenario: Consultar el historial en un móvil

- **WHEN** el jugador abre el menú de navegación y selecciona sus partidas en una ventana de 390 píxeles
- **THEN** el historial se muestra dentro del ancho de la pantalla.

#### Scenario: Revisar una partida con teclado

- **WHEN** el jugador recorre el diálogo de detalle con Tab, cambia de pestaña con las flechas y lo cierra con Escape
- **THEN** Tab recorre los controles visibles del diálogo, la pestaña seleccionada cambia y el foco vuelve al control desde el que abrió el detalle.

### Requirement: Plan manual y reflexiones

El jugador SHALL poder guardar y editar objetivos, cambiar su estado y conservar reflexiones vinculadas a partidas y objetivos de su perfil. Las reflexiones SHALL distinguir lo que el jugador declara haber practicado de las partidas registradas.

#### Scenario: Revisar un ejercicio propio

- **WHEN** el jugador guarda un objetivo y registra una reflexión asociada a una partida de su práctica
- **THEN** el plan y la revisión recuperan el objetivo y la reflexión en el mismo perfil tras recargar.

#### Scenario: Consultar una meta de revisión

- **WHEN** un objetivo tiene una meta de partidas y las reflexiones registran la práctica en una parte de ellas
- **THEN** el espacio muestra el avance del periodo y la práctica declarada como datos separados.

### Requirement: Vídeo de revisión asociado a la partida

La pestaña de vídeo SHALL permitir guardar un enlace HTTP o HTTPS y un desfase en segundos en el perfil activo. La interfaz SHALL abrir los enlaces de plataforma fuera de la aplicación y reproducir los archivos locales compatibles mediante el navegador.

#### Scenario: Recuperar un VOD guardado

- **WHEN** el jugador guarda un enlace válido con su desfase y vuelve a abrir la partida de ese perfil
- **THEN** el formulario recupera ambos valores y presenta la acción de reproducción correspondiente al enlace.

#### Scenario: Abrir un archivo local compatible

- **WHEN** el jugador selecciona un archivo local compatible con su navegador
- **THEN** el reproductor usa una dirección local del navegador y el archivo permanece en el dispositivo.

### Requirement: Lectura accesible de una comparación y sus datos

Al presentar una comparación de entrenamiento, el espacio SHALL identificar el indicador, su unidad, el intervalo y la cobertura de cada bloque. SHALL proporcionar una vista textual o tabular operable con teclado para consultar esos datos y abrir los casos de revisión disponibles.

#### Scenario: Leer la comparación sin interpretar colores

- **WHEN** un jugador consulta una métrica de Evolución con cobertura suficiente en ambos bloques
- **THEN** puede comparar los valores, unidades y periodos en una representación accesible y abrir una partida de apoyo mediante teclado.

#### Scenario: Dato ausente frente a un cero válido

- **WHEN** una comparación contiene una observación de cero y otra sin datos utilizables
- **THEN** la interfaz muestra el cero con su unidad, identifica la observación ausente y explica la limitación de la comparación.

#### Scenario: Conservar el contexto al volver de la partida

- **WHEN** el jugador vuelve desde un detalle abierto desde Evolución
- **THEN** se recuperan el indicador y los filtros seleccionados en el perfil y el foco vuelve al control de evidencia.

#### Scenario: Cambio de perfil con un detalle pendiente

- **WHEN** llega la respuesta de una partida del perfil anterior tras cambiar de perfil
- **THEN** la vista y el foco pertenecen al perfil activo aunque coincidan los identificadores de partida

#### Scenario: Revisar una partida desde el Plan

- **WHEN** se abre mediante teclado la evidencia disponible de un objetivo y se vuelve al Plan
- **THEN** se recuperan el objetivo y el foco en el control de origen del mismo perfil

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
