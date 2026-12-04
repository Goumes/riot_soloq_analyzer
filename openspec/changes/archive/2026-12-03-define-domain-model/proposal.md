## Why

La importación histórica, las respuestas de Riot y los análisis internos usan representaciones distintas. Un modelo canónico permite evolucionar los componentes sin perder identidad, precisión ni significado de los datos ausentes.

## What Changes

- Fijar el contrato v3 vigente entre Riot, la importación y el almacenamiento para identidad, cola, tiempos de partida y referencias de evidencia.
- Compartir la comprobación de plataforma de identificadores entre importación y descubrimiento de Riot. Verificar los casos representativos con fixtures sintéticos actuales y heredados.

### Dependencies

- `audit-existing-architecture` identifica modelos, consumidores y compatibilidad vigente.

## Capabilities

### New Capabilities

- [`analysis-domain-model`](specs/analysis-domain-model/spec.md) codifica la semántica canónica de identidad, unidades y ausencia.

### Modified Capabilities

## Impact

Modelos TypeScript, adaptadores de Riot, importación v3, persistencia y consumidores de análisis y coaching.
