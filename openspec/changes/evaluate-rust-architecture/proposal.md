## Why

El motor está dentro de sus consumidores TypeScript. Moverlo añade costes de ejecución, distribución y evolución del contrato.

## What Changes

- Comparar un backend principalmente Rust, un híbrido Rust/Python y el stack TypeScript actual con un núcleo Rust opcional.
- Usar el motor TypeScript como referencia de paridad. Probar WebAssembly para el Worker y proceso nativo para ejecución local cuando la frontera lo justifique.

## Capabilities

El cambio verifica compatibilidad o aporta evidencia técnica. Conserva los requisitos de producto registrados.

## Impact

Medir paridad, latencia, memoria, overhead de serialización, compatibilidad Worker/local y coste de mantenimiento para un cálculo representativo. Registrar un ADR con decisión y criterio cuantificado de adopción.

### Dependencies

- `benchmark-analytics-engine`
- `establish-data-contracts`
