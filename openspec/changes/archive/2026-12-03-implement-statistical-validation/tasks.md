## 1. Implementación y verificación

- [x] 1.1 Implementar la estimación por sesiones y verificar los límites de elegibilidad, el cero observado, la dispersión y los extremos binomiales con fixtures numéricos.
- [x] 1.2 Mostrar la estimación o el motivo de insuficiencia en Evolución y verificar el resultado compartido con el Coach en la comparación adjunta.

## Evidencia

- Los fixtures de dominio verifican los extremos binomiales con 8 y 20 sesiones, los cortes temporales, los ceros, los valores negativos o ausentes y la comparabilidad.
- La prueba de contexto verifica que el Coach recibe la misma lectura de Evolución para bloques de 20 y de 10 partidas. La renderización estática de React verificó el intervalo, los tamaños, el mensaje de insuficiencia y la comparación en modo Media.
- El 4 de diciembre de 2026 pasó la prueba de Playwright `web/e2e/evolution.spec.ts` con Wrangler en loopback. Comprueba el intervalo, el mensaje de insuficiencia y el cambio a Media.
