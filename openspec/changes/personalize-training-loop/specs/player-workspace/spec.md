## ADDED Requirements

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

- **WHEN** el historial confirma partidas nuevas del perfil por alta, apertura, actualización manual o detección pospartida disponible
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
