## 1. Protocolo y alcance

- [x] 1.1 Medir crecimiento, referencias vivas, bytes, sentencias, RAM pico de exportación/importación e invocaciones para 1501 partidas y casos por encima de umbrales de bytes y escrituras. Publicar límites con presupuesto del destino y alternativas para retención.
  - [Medición local, presupuesto inicial y retención](evidence/v3-budget.md).

## 2. Ida y vuelta

- [x] 2.1 Probar copia previa v3 y una segmentada con partidas, cronologías, notas, objetivos, rango y chat. Comparar huellas tras restaurar e intercalar reintento, corrupción, otro perfil y fallo antes de publicación.
  - [Prueba de ida y vuelta, reanudación y rollback](evidence/v4-roundtrip.md).
- [x] 2.2 Verificar en Windows con el runtime y almacén local elegidos. Publicar los límites que acrediten 1.1 y 2.1. Si se conserva D1 en el runtime, reproducir también con su emulador para regresiones. Una garantía alojada requiere un ensayo independiente en ese entorno.
  - [Recursos sintéticos de Node y SQLite en Windows x64](evidence/v4-roundtrip-windows-x64.json).
