# Proposal

## Why

La importación v3, la restauración v4 y la sincronización de Riot escriben en el mismo perfil. El repositorio mezcla reglas de identidad y conservación de evidencia con preparación SQL, reintentos y publicación. Una modificación local puede afectar a los tres recorridos y al historial del Coach.

## What Changes

- Fijar resultados de referencia por perfil y por formato antes de mover responsabilidades.
- Extraer las decisiones de combinación y validación de referencias de la preparación de escrituras. Conservar la transacción propia de cada entrada.
- Verificar aislamiento, recuperación y equivalencia de lecturas desde la aplicación tras cada extracción.

### Dependencies

Tras `streamline-development-loop`. Reutiliza `redesign-data-pipeline`, `version-analysis-provenance`, `restore-large-profile-histories`, `integrate-tauri-desktop` y `redesign-ai-coaching`. La prueba alojada de `harden-security` pertenece a otra modalidad.

## Capabilities

### New Capabilities

### Modified Capabilities

## Impact

Refactor interno de `web/lib/server/` bajo los contratos de [persistencia](../../../specs/private-data-persistence/spec.md), [ingesta](../../../specs/riot-data-ingestion/spec.md) y [Coach](../../../specs/coach-workspace/spec.md). Se exige paridad de formatos, límites, API, migraciones y resultados. Por eso se declara `skip_specs: true`. Cualquier diferencia observable requiere una decisión y un delta propios antes de adoptarla.
