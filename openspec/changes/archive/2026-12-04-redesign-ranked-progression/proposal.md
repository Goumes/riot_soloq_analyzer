## Why

El gráfico de rango y LP ya usa instantáneas fechadas y conserva datos de copias antiguas. Los cortes de la línea son difíciles de identificar y la procedencia solo se muestra al seleccionar una observación.

## What Changes

- Identificar la procedencia de las observaciones en la gráfica y en su consulta por teclado.
- Señalar los tramos sin continuidad con fechas y motivo para la cola y el periodo seleccionados.

## Capabilities

### Modified Capabilities

- [`ranked-progression`](../../../specs/ranked-progression/spec.md).

## Impact

La vista interpreta los registros con la estructura y el origen declarados en el historial existente. La resolución es el instante de cada observación de rango. Las copias conservan sus registros originales y la visualización se mantiene dentro de la evidencia de rango y LP disponible.

### Dependencies

- `define-domain-model`
