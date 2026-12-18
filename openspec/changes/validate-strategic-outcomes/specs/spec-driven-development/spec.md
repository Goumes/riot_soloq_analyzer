## ADDED Requirements

### Requirement: Verificación independiente de los criterios de producto

La verificación por hito y el cierre de la visión SHALL conservar una revisión de referencia recuperable y evidencia por criterio de corrección, utilidad, experiencia, rendimiento, seguridad y preservación de datos. El dictamen SHALL registrar método, tamaño y entorno, revisión independiente y límites pendientes.

#### Scenario: Evidencia insuficiente para un criterio

- **WHEN** solo existe evidencia sintética o el entorno autorizado requerido está bloqueado
- **THEN** el dictamen conserva el alcance demostrado, identifica el bloqueo y mantiene abierto el criterio que requiere evidencia adicional

#### Scenario: Aceptación de la entrega privada Windows

- **WHEN** se evalúa el candidato al canal privado Windows
- **THEN** el dictamen identifica el instalador, sus recorridos, los resultados y los criterios pendientes de fases posteriores, y exige evidencia del entorno que sirve cada capacidad evaluada

#### Scenario: Comparación entre hitos

- **WHEN** se contrasta una entrega con otra de distinto SHA o entorno
- **THEN** el dictamen identifica los recorridos comparables, limita las excepciones al paquete original y distingue las observaciones de jugadores de los ensayos sintéticos
