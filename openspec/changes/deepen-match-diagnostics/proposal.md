# Proposal

## Why

El detalle actual registra secuencias y proximidad a eventos. Falta comparar oportunidades observables y localizar patrones recurrentes sin atribuir decisiones ni simular trayectorias.

## What Changes

- Derivar una lectura pospartida de cambios de ventaja y muertes alrededor de objetivos, con denominadores, fases y controles de cobertura.
- Añadir una distribución espacial de eventos observados y un recuento comparable de patrones personales por ventanas.

### Dependencies

`reconcile-analytic-eligibility`, `align-checkpoint-metric-validity`, `define-domain-model` y `redesign-data-pipeline`.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`match-analysis`](../../specs/match-analysis/spec.md) incorpora conversión de ventajas, patrones y análisis espacial discreto.

## Impact

Dominio analítico TypeScript, detalle de partida y evidencia reutilizable en Evolución y Coach. Visión §§5–6.
