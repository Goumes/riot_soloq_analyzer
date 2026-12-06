# Proposal

## Why

El pipeline conserva cobertura y progreso de actualización. Las versiones de contratos y de instantáneas no bastan para identificar qué definición de métrica produjo un resultado histórico ni medir su obsolescencia.

## What Changes

- Registrar origen, versión de normalización y definición de métrica para los resultados derivados prioritarios.
- Invalidar selectivamente cuando cambie la fuente o definición, y contabilizar cobertura, fallos y reintentos sin datos personales.

### Dependencies

`establish-data-contracts`, `redesign-data-pipeline` e `implement-evidence-traceability`. Preparar fixtures con el dominio compartido. Implementar el almacenamiento sobre el contrato local tras `integrate-tauri-desktop` 1.3. Acordar metadatos portátiles con `restore-large-profile-histories` antes de editar el esquema.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`riot-data-ingestion`](../../../specs/riot-data-ingestion/spec.md) incorpora procedencia por versión, invalidación y observabilidad de resultados derivados.

## Impact

Catálogo de métricas, entradas de evidencia y observabilidad, con compatibilidad de datos previos. Visión §§5, 8, 11–14.
