## Why

Si el ADR selecciona Rust, la transición debe avanzar por capacidades y conservar los resultados de versiones previas.

## What Changes

- Migrar inicialmente un agregado temporal puro detrás de un adaptador reversible y verificar paridad en sus consumidores.

## Capabilities

El cambio verifica compatibilidad o aporta evidencia técnica. Conserva los requisitos de producto registrados.

## Impact

Enrutar el cálculo por un adaptador con el contrato neutral. Ejecutar ambos motores sobre fixtures comunes y distinguir incompatibilidades del contrato y de precisión. Seleccionar el nuevo motor solo tras verificar los criterios del ADR.

### Dependencies

- `evaluate-rust-architecture`
- `establish-data-contracts`
- `align-checkpoint-metric-validity`
