## ADDED Requirements

### Requirement: Descubrimiento dialogado de prioridades

El Coach SHALL preguntar qué quiere conseguir el jugador, admitir que aún no lo sepa y contrastar sus inquietudes con la evidencia del perfil. SHALL explicar su recomendación por su relevancia para la meta, recurrencia, posibilidad de practicar y solidez de los ejemplos. El jugador SHALL poder corregir la interpretación, elegir otra prioridad o aplazar la decisión.

#### Scenario: Sin una idea inicial

- **WHEN** el jugador elige «No sé por dónde empezar» y hay historial pertinente
- **THEN** el Coach explica qué revisó, destaca una prioridad candidata con ejemplos que se pueden abrir y pregunta si encaja antes de preparar el ejercicio

#### Scenario: Otra prioridad parece más útil

- **WHEN** el jugador sospecha un problema y los datos sugieren otra explicación
- **THEN** el Coach expone qué respalda y qué limita cada hipótesis, pide el contexto que podría cambiar su recomendación y respeta la elección del jugador

#### Scenario: Una partida aislada o datos insuficientes

- **WHEN** el historial no permite acreditar un patrón
- **THEN** el Coach distingue una observación aislada de una recurrencia y propone una pregunta o una práctica exploratoria sin inventar una debilidad ni exigir un historial mínimo para conversar

### Requirement: Acuerdo de entrenamiento y revisión de sesión

El Coach SHALL proponer en lenguaje del jugador qué problema trabajar, cuándo actuar, qué hacer, qué registrar, cómo valorar el resultado y cuándo revisar, ajustar o cerrar. SHALL permitir criterios cuantitativos, cualitativos o mixtos y conservar la decisión del jugador mediante las propuestas confirmadas del perfil.

#### Scenario: Preparar un ejercicio propio

- **WHEN** el jugador acepta explorar una habilidad que no figura en las categorías iniciales
- **THEN** puede acordar un ejercicio con preguntas propias o indicadores derivados verificables y revisar la definición antes de activarla sin escoger una categoría predefinida

#### Scenario: Acordar qué practicar primero

- **WHEN** el plan propuesto mantiene varios ejercicios activos
- **THEN** el Coach explica cuál recomienda para la siguiente partida y por qué, y el jugador puede elegir otro antes de confirmar la prioridad que mostrará Inicio

#### Scenario: Ejercicio sin plazo numérico

- **WHEN** se acuerda revisar una habilidad cuando se presente una situación concreta, sin fijar un número de partidas
- **THEN** tanto el alta manual como la propuesta del Coach conservan esa condición al confirmar y recargar, sin añadir un plazo ni un indicador por defecto
- **AND** mencionar muertes al explicar otra inquietud no activa un seguimiento de supervivencia ni añade ejemplos irrelevantes a la revisión

#### Scenario: Pedir un consejo para la siguiente partida

- **WHEN** el jugador solicita expresamente un consejo breve sobre la partida elegida, con o sin reflexión
- **THEN** el Coach comunica una observación respaldada o el límite de la evidencia y propone una acción concreta ligada al ejercicio para la siguiente partida
- **AND** el turno no declara una tendencia a partir de una sola partida, no modifica el acuerdo ni da por revisada la sesión

#### Scenario: Revisar una sesión y adaptar el ejercicio

- **WHEN** el jugador solicita revisar las partidas elegidas con un plan activo
- **THEN** el Coach recupera el ejercicio vigente, las partidas, los registros y la revisión previa, distingue resultado de aplicación y explica qué mantendría o cambiaría y por qué
- **AND** si faltan datos determinantes pide el contexto necesario y deja el acuerdo vigente hasta que se confirme una decisión

#### Scenario: Reintentar una revisión solicitada

- **WHEN** la misma solicitud de revisión se repite por doble pulsación o por recuperación de la respuesta
- **THEN** se recupera un único turno del perfil correspondiente con las partidas elegidas sin lanzar otra inferencia

#### Scenario: Cerrar y pasar a otra prioridad

- **WHEN** el jugador y el Coach revisan el criterio de cierre y el jugador confirma cerrar
- **THEN** se guarda el motivo con la evidencia y se ofrece retomar otra inquietud o revisar nuevas prioridades sin activar automáticamente otro ejercicio

### Requirement: Reaparición de un problema superado

Solo durante una revisión de sesión solicitada, el Coach SHALL señalar la reaparición de un problema cerrado por logro cuando la evidencia posterior al cierre sea suficiente según el acuerdo personal. SHALL mostrar las jugadas, explicar su importancia frente a la prioridad actual y proponer retomarlo solo si lo justifica. La propuesta SHALL requerir confirmación explícita.

#### Scenario: Reaparición respaldada por la sesión

- **WHEN** las partidas seleccionadas muestran de nuevo el patrón en situaciones comparables y cumplen el criterio de evidencia del acuerdo cerrado
- **THEN** el Coach enlaza el cierre y las jugadas posteriores, explica qué se ha repetido y si conviene retomar el problema aunque el ejercicio actual trate otra habilidad
- **AND** comunica su recomendación en el mismo turno sin emitir alertas ni activar ejercicios

#### Scenario: Observación aislada o evidencia insuficiente

- **WHEN** solo se observa una jugada aislada, falta contexto determinante o las partidas quedan fuera del ámbito del acuerdo
- **THEN** el Coach evita afirmar que ha vuelto el problema o proponer su reactivación y puede pedir una aclaración pertinente durante la revisión

#### Scenario: Decidir si se retoma la práctica

- **WHEN** el jugador recibe una propuesta para retomar un problema superado
- **THEN** aplazarla o rechazarla conserva el cierre y el plan vigente
- **AND** confirmarla inicia una nueva etapa vinculada al cierre anterior y aplica únicamente los cambios de prioridad que el jugador haya aceptado
