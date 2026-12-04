# Proposal

## Why

Una muestra de oro a 15:16 puede entrar en el Coach como dato de minuto 15 y una cronología no reconciliada puede ofrecer candidatos de revisión. Ambas discrepancias afectan la interpretación del jugador.

## What Changes

- Aplicar el mismo criterio de elegibilidad a valores del Coach y Evolución, incluidos los puntos publicados fuera de 10/14 y los dominios admitidos.
- Hacer que el detalle y el Coach acuerden la elegibilidad de candidatos derivados, manteniendo el marcador y el diagnóstico de cobertura.

### Dependencies

`align-checkpoint-metric-validity`, `define-domain-model` e `implement-evidence-traceability`.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`competitive-analytics`](../../../specs/competitive-analytics/spec.md) incorpora elegibilidad uniforme de muestras y jugadas derivadas.
- [`match-analysis`](../../../specs/match-analysis/spec.md) alinea los candidatos de revisión entre consumidores.

## Impact

Normalización, agregados, detalle, comparaciones y paquetes del Coach. Visión §§5, 8, 11 y 13.
