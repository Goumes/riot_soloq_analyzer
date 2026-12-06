# Proposal

## Why

La trayectoria ya distingue observaciones, fuentes y huecos. El calendario acotado y la cobertura desigual de colas limitan la lectura de periodos largos.

## What Changes

- Versionar rangos de temporadas verificables por plataforma y publicar sus límites de cobertura.
- Mostrar tendencia, rachas y número de partidas elegibles para el mismo periodo y cola cuando hay evidencia suficiente.

### Dependencies

`redesign-ranked-progression` y `redesign-data-pipeline`. Es opcional para el primer canal privado. El piloto Windows acredita el gráfico existente. La ampliación de indicadores usa observaciones fechadas y conserva huecos. Comparar habilidades solo si `track-training-outcomes` aporta ventanas compatibles.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`ranked-progression`](../../specs/ranked-progression/spec.md) incorpora cobertura versionada de temporadas y tendencias por periodo.

## Impact

Dominio de rango, ingestión si una fuente está autorizada y trayectoria en Evolución. Visión §§6–7.
