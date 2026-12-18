## Why

La sincronización y la importación deben conservar la procedencia y la evidencia al operar con interrupciones, respuestas parciales y escrituras concurrentes.

## What Changes

- Delimitar adquisición, normalización, persistencia y seguimiento del avance mediante los contratos del dominio.
- Definir cómo se reanuda trabajo interrumpido y cómo se resuelven escrituras concurrentes entre actualización e importación.

### Dependencies

- `establish-data-contracts` fija las entradas, transiciones y resultados verificables.
- `repair-backup-roundtrip` fija el comportamiento de importación y restauración que se debe preservar.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`riot-data-ingestion`](../../../specs/riot-data-ingestion/spec.md) asegura reanudación, cobertura y consistencia ante escrituras concurrentes.

## Impact

Cliente de Riot, normalizador, trabajos de actualización, repositorios D1 y API de importación.
