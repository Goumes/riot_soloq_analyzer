## Why

Las cargas grandes pueden afectar el arranque, las copias y la actualización. Las mediciones por etapa permiten atribuir el coste y evaluar mejoras con la misma carga y condiciones.

## What Changes

- Establecer mediciones y presupuestos reproducibles para operaciones representativas antes de intervenir.
- Optimizar los cuellos de botella confirmados y verificar resultados equivalentes, recursos de ejecución y latencia.

### Dependencies

- `benchmark-analytics-engine` proporciona mediciones y fixtures del motor.
- `redesign-data-pipeline` fija los flujos que se medirán y su semántica de reanudación.

## Capabilities

### New Capabilities

- [`performance-budgets`](specs/performance-budgets/spec.md) mide operaciones y ayuda a detectar regresiones con cargas versionadas.

### Modified Capabilities

## Impact

API y arranque web, consultas D1, importación y exportación, ingesta y cálculo analítico.
