## ADDED Requirements

### Requirement: Versiones de fuentes y resultados analíticos derivados

El resultado derivado SHALL poder identificar fuente, versión de normalización y definición de métrica, o declarar procedencia desconocida para datos anteriores. El sistema SHALL diferenciar resultados actuales y obsoletos y emitir recuentos de fallos, reintentos y cobertura sin identificadores personales.

#### Scenario: Corrección parcial de la fuente

- **WHEN** cambia una cronología y se mantiene el marcador
- **THEN** solo los derivados afectados dejan de ser elegibles como vigentes, el marcador y evidencia histórica se conservan y el resultado nuevo registra su procedencia
