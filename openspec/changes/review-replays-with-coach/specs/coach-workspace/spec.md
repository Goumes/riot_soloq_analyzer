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

## MODIFIED Requirements

### Requirement: Procedencia verificable de observaciones del coach

El Coach SHALL asociar las observaciones estructuradas con fuentes versionadas disponibles en el turno y pertenecientes al perfil activo. El visor SHALL identificar si cada fuente corresponde a un dato de Riot, un indicador calculado, una declaración del jugador, material público o una captura temporal de repetición, y mostrar su cobertura y contexto cuando estén disponibles.

#### Scenario: Abrir el soporte de una observación cuantitativa

- **WHEN** la respuesta cita un indicador válido calculado para dos muestras
- **THEN** el visor recupera su definición, unidad, muestras, cobertura y versión usada en el turno.

#### Scenario: Fuente ajena, fabricada o posterior al turno

- **WHEN** una observación enumera una fuente que el turno no recibió o que pertenece a otro perfil
- **THEN** el visor indica que el respaldo está sin verificar y el servidor impide publicar un enlace con esa referencia.

#### Scenario: Corrección posterior de la cronología

- **WHEN** se modifica una cronología usada por un turno ya guardado
- **THEN** la consulta del turno conserva la versión histórica y el estado de la fuente refleja que existe una versión más reciente.

#### Scenario: Consultar una interpretación visual después de descartar las imágenes

- **WHEN** se abre una respuesta apoyada en capturas que el jugador envió en ese turno
- **THEN** el visor indica el origen visual, la partida y los instantes enviados, permite abrir el intercambio y explica que las imágenes ya no están disponibles
- **AND** una captura descartada antes del envío no puede respaldar una observación y una respuesta posterior de texto no afirma haber visto la imagen original
