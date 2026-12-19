## ADDED Requirements

### Requirement: Verificación independiente de los criterios de producto

La verificación por hito SHALL conservar una revisión de referencia recuperable y evidencia por criterio de corrección, utilidad, experiencia, rendimiento, seguridad y preservación de datos. El dictamen SHALL registrar método, tamaño y entorno, revisión independiente y límites pendientes. La aceptación individual de Windows SHALL poder resolverse con la prueba del responsable y controles aplicables sin exigir jugadores externos ni dar por demostrada la utilidad sostenida.

#### Scenario: Evidencia insuficiente para un criterio

- **WHEN** solo existe evidencia sintética o el entorno autorizado requerido está bloqueado
- **THEN** el dictamen conserva el alcance demostrado, identifica el bloqueo y mantiene abierto el criterio que requiere evidencia adicional

#### Scenario: Aceptación de la entrega privada Windows

- **WHEN** se evalúa el candidato al canal privado Windows
- **THEN** el dictamen identifica el instalador, sus recorridos, los resultados y los criterios pendientes de fases posteriores, y exige evidencia del entorno que sirve cada capacidad evaluada

#### Scenario: Comparación entre hitos

- **WHEN** se contrasta una entrega con otra de distinto SHA o entorno
- **THEN** el dictamen identifica los recorridos comparables, limita las excepciones al paquete original y distingue las observaciones de jugadores de los ensayos sintéticos

#### Scenario: Prueba personal de una versión

- **WHEN** el responsable comunica en conversación que ha probado el recorrido personal en una versión identificada y se cumplen sus controles técnicos
- **THEN** se registra qué pudo hacer, qué dificultades tuvo y su decisión sobre esa versión, sin exigir un formulario, una segunda persona usuaria ni varias sesiones

#### Scenario: Una dificultad impide continuar

- **WHEN** el responsable no puede completar una acción esencial o indica que necesita cambios antes de aceptar la versión
- **THEN** se conserva el paso afectado, lo esperado y lo observado, se vincula la corrección a su requisito y se pide comprobar ese paso en el candidato corregido antes de aceptar

#### Scenario: Comentarios posteriores de otros jugadores

- **WHEN** el responsable decide compartir una versión y transmite las observaciones de otros jugadores
- **THEN** se separan por versión y recorrido, se agrupan los problemas repetidos y se conserva la distinción entre comentarios puntuales y evidencia longitudinal
