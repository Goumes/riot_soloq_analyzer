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

### Requirement: Siguiente acción personal desde Inicio

Inicio SHALL destacar una acción del ejercicio principal acordado con el Coach o elegido por el jugador y explicar su propósito. SHALL permitir cambiar la selección sin cerrar los demás ejercicios ni exigir elegir en cada sesión. El recorrido principal SHALL destacar solo indicadores vinculados al acuerdo o pregunta en revisión y mantener accesibles las estadísticas generales, el historial y el plan manual.

#### Scenario: Historial disponible sin plan

- **WHEN** el jugador llega con partidas y sin una prioridad activa
- **THEN** puede expresar una inquietud o pedir orientación desde Inicio sin crear un objetivo, elegir métricas ni repetir la selección de cuenta

#### Scenario: Preparar la siguiente partida

- **WHEN** el jugador vuelve con un acuerdo activo
- **THEN** ve la situación que debe reconocer, la acción que quiere practicar y cómo comprobarla, aunque el ejercicio sea cualitativo o el Coach esté desconectado

#### Scenario: Cambiar de ejercicio para la siguiente partida

- **WHEN** hay varios ejercicios activos y el jugador elige desde Inicio uno distinto al acordado como principal
- **THEN** se actualizan la acción y el recordatorio para la siguiente partida y se conserva la selección al volver al perfil sin iniciar un turno del Coach
- **AND** los demás ejercicios siguen accesibles y activos, y los registros y borradores anteriores siguen vinculados a su ejercicio y partida originales

#### Scenario: La prioridad anterior deja de estar activa

- **WHEN** el ejercicio elegido se cierra y quedan varios activos sin una nueva prioridad confirmada
- **THEN** Inicio ofrece elegir entre los disponibles sin reactivar el cerrado ni imponer uno según estadísticas genéricas

#### Scenario: Sincronizar sin consumir un turno

- **WHEN** el historial confirma partidas nuevas del perfil por alta, apertura, actualización manual o regreso con la opción activa
- **THEN** el progreso se actualiza localmente y se prepara la selección editable de partidas sin revisar para ese perfil, incluso si el Coach está desconectado
- **AND** se conserva la selección del jugador ante reintentos, sin duplicar partidas ni iniciar inferencia al sincronizar, navegar o terminar la sesión

#### Scenario: Revisar la sesión desde Inicio

- **WHEN** el jugador ve la selección de partidas y el ejercicio en Inicio
- **THEN** puede cambiar la selección o pedir la revisión con una sola acción explícita sobre la selección visible
- **AND** la petición conserva el borrador de chat y sus adjuntos sin incluirlos en el envío

#### Scenario: Coach desconectado

- **WHEN** el jugador intenta revisar sin conexión al Coach y más tarde recupera la conexión
- **THEN** puede seguir consultando su progreso y retomar la selección sin que se envíe una petición automática

### Requirement: Registro breve y continuidad entre vistas

El jugador SHALL poder registrar y corregir la práctica desde la partida reciente con el ejercicio visible, sin escribir texto obligatorio. Plan, Evolución y Coach SHALL compartir el registro y sus referencias. La lectura por partida SHALL permitir consultar la evidencia y volver al punto de partida con teclado.

#### Scenario: Volver a jugar sin completar la reflexión

- **WHEN** se incorpora una partida elegible y hay un ejercicio activo
- **THEN** Inicio muestra la lectura de la partida, el recordatorio para la siguiente y una pregunta breve ligada al ejercicio, incluso con el Coach desconectado
- **AND** el jugador puede omitirla sin bloquear la navegación, cambiar el acuerdo ni registrar que no practicó

#### Scenario: Varias partidas sincronizadas juntas

- **WHEN** se incorporan varias partidas elegibles a la vez
- **THEN** se identifica la más reciente y se puede elegir otra sin responder por las anteriores ni trasladar respuestas entre partidas

#### Scenario: Registrar sin abrir un formulario de reflexión

- **WHEN** hay un ejercicio vigente y una partida reciente elegible
- **THEN** desde Inicio se puede indicar en una acción «Lo probé», «No lo probé» o «No hubo ocasión», con nota opcional, confirmación visible y opción de corregir
- **AND** omitir el registro deja la partida sin evaluar

#### Scenario: Corrección y nueva consulta

- **WHEN** se corrige la declaración de una partida y se vuelve a abrir el plan
- **THEN** el recuento refleja una única respuesta vigente por partida y ejercicio, conserva las reflexiones detalladas y permite abrir la revisión con el contexto actualizado

#### Scenario: Registro fallido o cambio de perfil

- **WHEN** falla el guardado o se cambia de perfil mientras llega la respuesta
- **THEN** solo el perfil de origen puede recuperar o reintentar el registro y ninguna vista presenta como guardada una escritura fallida
