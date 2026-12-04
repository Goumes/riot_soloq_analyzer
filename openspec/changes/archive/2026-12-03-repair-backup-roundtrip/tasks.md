## 1. Contrato de respaldo

- [x] 1.1 Reutilizar la reproducción de 1.001 partidas y fijar los límites de archivo, historial y lote.
- [x] 1.2 Implementar el presupuesto compartido para copia completa v3 y conservar las comprobaciones y la transacción de la restauración.

## 2. Verificación

- [x] 2.1 Probar ida y vuelta por encima de 1.000 partidas, referencias entre lotes, reintento, fallo de escritura y rechazo de copias fuera de capacidad.

La suite web pasó 224 pruebas. `web/tests/backup-roundtrip.test.ts` cubre 1.001 partidas en SQLite, alta y restauración en un perfil existente, estado de revisión, rollback, vínculos y tamaños. Pasaron ESLint y TypeScript. La revisión independiente usó el lanzamiento nativo `gpt-6.2-sol` con `high` y detectó huecos de restauración y lecturas repetidas que se corrigieron. La prueba local deja pendiente medir el techo de recursos del Worker alojado.
