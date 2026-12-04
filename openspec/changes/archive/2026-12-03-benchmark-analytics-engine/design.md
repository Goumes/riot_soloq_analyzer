## Context

La evaluación de Rust necesita una línea base reproducible del motor TypeScript, incluidos coste de serialización y volumen de datos.

## Decisions

Ejecuta cada caso con calentamiento y repeticiones, conserva mediana, p95 y memoria cuando sea posible, y describe hardware, runtime y tamaños. Confirma la igualdad de resultados entre repeticiones.
