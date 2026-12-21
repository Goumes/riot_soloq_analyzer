## ADDED Requirements

### Requirement: Continuidad y rectificación del aprendizaje por perfil

La aplicación SHALL preservar por perfil el recorrido de revisión, las evidencias de aprendizaje, su procedencia y sus correcciones en copias completas y segmentadas. SHALL mantener las referencias temporales sin guardar capturas y evitar que observaciones sustituidas sigan justificando conclusiones actuales.

#### Scenario: Perfiles con identificadores coincidentes

- **WHEN** dos perfiles comparten identificadores de partida, ejercicio e instante y se cambia de perfil durante una respuesta
- **THEN** la respuesta tardía no modifica la sesión ni las competencias del nuevo perfil y sus antecedentes permanecen separados

#### Scenario: Corregir y restaurar

- **WHEN** se corrige un caso considerado autónomo porque hubo una pista y se restaura cualquiera de las dos modalidades de copia
- **THEN** se recuperan el punto pendiente, la corrección y su procedencia, se revisan las conclusiones dependientes y el caso cuenta una sola vez como asistido
- **AND** una referencia ausente queda marcada como no verificable y nunca se resuelve en otro perfil

#### Scenario: Historial anterior al seguimiento

- **WHEN** se abre una copia compatible que solo contiene conversaciones y acuerdos antiguos
- **THEN** se conserva el historial sin asignar niveles ni reconstruir automáticamente una intención o una competencia a partir del texto
