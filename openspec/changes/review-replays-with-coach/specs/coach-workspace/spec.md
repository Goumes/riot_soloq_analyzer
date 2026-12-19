## ADDED Requirements

### Requirement: Conversación situada en una jugada

El Coach SHALL admitir preguntas y réplicas por punto de partida con texto y evidencia temporal disponible por defecto. SHALL distinguir hechos registrados, declaraciones, imágenes recibidas e interpretaciones. El jugador SHALL poder retomar conversaciones de su perfil desde la partida o desde un ejercicio relacionado.

#### Scenario: Selección guiada

- **WHEN** el jugador pide al Coach momentos para revisar
- **THEN** recibe sugerencias justificadas por su pregunta o ejercicio con enlaces a instantes disponibles, o una explicación de la evidencia que falta

#### Scenario: Pregunta sin imágenes

- **WHEN** se pregunta por una decisión que depende de información visual ausente
- **THEN** el Coach usa la cronología pertinente y lo que declara el jugador, identifica lo que desconoce y permite continuar por texto sin exigir imágenes

#### Scenario: Volver a una discusión previa

- **WHEN** en otra sesión se consulta un problema relacionado con una jugada revisada
- **THEN** el Coach puede recuperar la conclusión y su referencia, abrir el intercambio original a petición y distinguir una hipótesis previa de una práctica confirmada sin modificar el plan automáticamente
