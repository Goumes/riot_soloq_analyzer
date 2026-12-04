## 1. Línea base

- [x] 1.1 Medir arranque, ingesta, copia y análisis para cargas sintéticas documentadas. Registrar entorno, distribución, volumen y costes atribuibles antes de cambiar producción.
- [x] 1.2 Fijar presupuestos y optimizar el cuello de botella de mayor coste confirmado. Repetir las mediciones bajo las condiciones documentadas y verificar resultados equivalentes.

## 2. Prevención de regresiones

- [x] 2.1 Incorporar comprobaciones reproducibles y tolerancias justificadas a CI. Verificar que un resultado fuera de presupuesto se identifica junto con la operación afectada.

## Evidencia

- [Mediciones reproducibles](../../../../docs/audit/performance.md) de arranque, ingesta, reimportación, exportación y análisis. Se reutilizó la carga TypeScript y se compararon dos ejecuciones por versión.
- El análisis de CPU local identificó trabajo repetido al construir fotogramas y validar referencias. Las dos versiones produjeron huellas iguales para los resultados analíticos y de copia en ambos volúmenes.
- Las comprobaciones de tamaño se integraron en el workflow web. Al reducir temporalmente el presupuesto del paquete a un byte, el comando devolvió un error que identificó el paquete de 20 partidas, sus 170.693 bytes y el presupuesto.
- Pasaron 240 pruebas web, TypeScript, ESLint y la compilación. La revisión independiente comparó 15 casos con la implementación de referencia e incluyó cronologías parciales, sumas sensibles al orden y entradas rechazadas. La revisión usó `gpt-6.2-sol` con esfuerzo `medium` mediante el lanzador nativo.
