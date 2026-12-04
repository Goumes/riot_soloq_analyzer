## Context

El motor está dentro de sus consumidores TypeScript. Moverlo añade costes de ejecución, distribución y evolución del contrato.

## Decisions

Usar una métrica representativa del motor y los mismos fixtures para los tres diseños. Comparar la salida, el tiempo de cálculo y el coste de cruzar la frontera de ejecución antes de ampliar el prototipo.

| Alternativa | Hipótesis que se debe comprobar |
|---|---|
| Backend principalmente Rust | Un runtime nativo dedicado gana capacidad y aislamiento. Medir su coste de operación y cómo se mantienen el acceso privado y los datos. |
| Híbrido Rust/Python | El motor puede evolucionar independientemente del coach y de la experimentación. Medir serialización, distribución y la complejidad de dos runtimes. |
| TypeScript con núcleo Rust opcional | React, Worker y D1 pueden conservar sus contratos. Medir WebAssembly en el Worker y, si aporta valor, un binario de análisis local. |

El ADR registra paridad, latencia, memoria, coste de despliegue, portabilidad, mantenimiento y reversión. La selección de librerías se hace después de identificar el cuello de botella.
