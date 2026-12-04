## 1. Implementación y verificación

- [x] 1.1 Modelar los tramos visibles y la procedencia de rango. Verificar cola, hueco, reinicio y datos heredados con `node --experimental-transform-types --test --experimental-test-isolation=none web/tests/rank.test.ts`.
- [x] 1.2 Mostrar los tramos y la procedencia en la gráfica y comprobar su consulta por teclado con `npm run build` y Playwright.

Pasaron la compilación, la comprobación de tipos y las ocho pruebas del dominio. El 4 de diciembre de 2026 pasó `web/e2e/rank.spec.ts` con Wrangler en loopback. Verifica los símbolos de origen, los 0 LP de una copia, dos tramos sin continuidad, la interacción por teclado y los filtros de cola, temporada y resolución.
