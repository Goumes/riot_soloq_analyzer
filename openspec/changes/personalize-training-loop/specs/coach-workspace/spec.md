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
