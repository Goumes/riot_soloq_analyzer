## 1. Implementación y verificación

- [x] 1.1 Construir un prototipo pequeño y efímero detrás del mismo fixture de contrato.
- [x] 1.2 Comparar los resultados con la línea base y registrar la decisión, condiciones de reversión y límites.

Dos ejecuciones de `experiments/analytics-runtime/benchmark.mjs` comprobaron 14 casos y obtuvieron las mismas huellas para los cuatro tamaños. `node experiments/analytics-runtime/worker-smoke.mjs` reprodujo los resultados de dos peticiones sintéticas en Miniflare. Las instrucciones de reproducción están en `experiments/analytics-runtime/README.md` y la comparación y decisión en `docs/adr/0002-evaluar-nucleo-analitico-rust.md`.

La implementación del prototipo se delegó mediante el lanzador nativo de Codex a `gpt-6.2-sol` con esfuerzo `medium`. La revisión de compatibilidad y la decisión se integraron en la sesión principal.
