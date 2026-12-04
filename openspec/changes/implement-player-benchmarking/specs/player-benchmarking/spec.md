## ADDED Requirements

### Requirement: Comparación de cohortes equivalentes

El sistema SHALL publicar benchmarks solo para cohortes elegibles con filtros, procedencia y tamaño efectivo indicados.

#### Scenario: Partidas de colas distintas

- **WHEN** un benchmark se solicita para una cola concreta
- **THEN** las partidas de otra cola quedan fuera y se indican los filtros y el tamaño de la cohorte
