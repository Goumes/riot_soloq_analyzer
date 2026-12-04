## Why

La evaluación de Rust necesita una línea base reproducible del motor TypeScript, incluidos coste de serialización y volumen de datos.

## What Changes

- Medir normalización, agregación y preparación de contexto con fixtures sintéticos de tamaño distinto.

## Capabilities

El cambio verifica compatibilidad o aporta evidencia técnica. Conserva los requisitos de producto registrados.

## Impact

Ejecuta cada caso con calentamiento y repeticiones, conserva mediana, p95 y memoria cuando sea posible, y describe hardware, runtime y tamaños. Confirma la igualdad de resultados entre repeticiones.

### Dependencies

- `audit-existing-architecture`
- `align-checkpoint-metric-validity`
