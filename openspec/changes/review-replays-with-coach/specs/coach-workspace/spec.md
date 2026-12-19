## ADDED Requirements

### Requirement: Conversación situada en una jugada

El Coach SHALL admitir preguntas y réplicas por jugada con texto y evidencia temporal disponible por defecto. SHALL distinguir hechos registrados, declaraciones, imágenes recibidas e interpretaciones. El jugador SHALL poder retomar conversaciones de su perfil desde la partida o desde un ejercicio relacionado.

#### Scenario: Selección guiada

- **WHEN** el jugador pide al Coach momentos para revisar
- **THEN** recibe sugerencias justificadas por su pregunta o ejercicio con enlaces a instantes disponibles, o una explicación de la evidencia que falta

#### Scenario: Pregunta sin imágenes

- **WHEN** se pregunta por una decisión que depende de información visual ausente
- **THEN** el Coach usa la cronología pertinente y lo que declara el jugador, identifica lo que desconoce y permite continuar por texto sin exigir imágenes

### Requirement: Uso selectivo de revisiones anteriores

En cada consulta solicitada por el jugador, el Coach SHALL recuperar automáticamente solo antecedentes del perfil activo pertinentes para la pregunta o el ejercicio. SHALL identificar su procedencia y distinguir hipótesis de conclusiones confirmadas. Todo cambio del plan SHALL requerir la confirmación explícita de la propuesta vigente.

#### Scenario: Volver a una discusión previa

- **WHEN** en otra sesión se consulta un problema relacionado con una jugada revisada
- **THEN** el Coach recupera la observación pertinente sin que el jugador tenga que marcarla ni pedirla por separado, explica su relación y enlaza la partida y el instante para abrir el intercambio original
- **AND** una hipótesis anterior sigue identificada como tal aunque vuelva a mencionarse

#### Scenario: Historial sin relación con la consulta

- **WHEN** las revisiones anteriores del perfil tratan otros problemas y otro perfil tiene una jugada similar
- **THEN** el turno se resuelve sin incluir esos antecedentes ni iniciar otra inferencia y el jugador conserva acceso a su propio historial

#### Scenario: Propuesta basada en una conclusión confirmada

- **WHEN** el Coach sugiere ajustar el ejercicio a partir de una conclusión que el jugador ya había confirmado
- **THEN** muestra la propuesta con su evidencia y mantiene el plan vigente si el jugador la rechaza o la deja pendiente
