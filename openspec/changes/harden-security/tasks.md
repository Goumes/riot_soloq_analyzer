## 1. Aislamiento

- [x] 1.1 Mapear las rutas privadas y probar en el Worker identidad ausente, identidad ajena, origen incorrecto, almacenamiento por perfil, exportación y minimización en errores y registros.
- [ ] 1.2 Probar correlación, autenticación e idempotencia del callback del puente con datos sintéticos. Corregir las desviaciones confirmadas con una prueba de regresión por caso.

## 2. Verificación alojada

- [ ] 2.1 Preparar un ensayo de acceso y separación de datos con dos cuentas. Ejecutarlo en un entorno alojado expresamente autorizado y conservar evidencia anonimizada de acceso, aislamiento y recuperación del perfil.

## Evidencia y continuidad

- Worker de producción en `5cf05c7` con dos identidades sintéticas. La matriz pasó en 22 patrones de ruta y verificó `no-store` en 87 respuestas. Las dos cuentas recuperaron su propia partida con ID coincidente, contexto y exportación. Se verificaron los errores de almacenamiento y proveedor con datos privados sintéticos y cero conexiones salientes. [Guion y resultados](../../../experiments/desktop-security/README.md)
- Los callbacks concurrentes dieron un solo resultado con el stream y la reconciliación retenidos. La tarea 1.2 conserva las comprobaciones del vínculo exacto entre perfil, conversación y turno. [Evidencia](../../../experiments/desktop-web/evidence/f004b5f-wsl2-callback-first.json)
- **Bloqueo.** La comprobación de proveedor alojado requiere un Worker y una D1 de prueba aislados en una cuenta autorizada, con dos identidades sintéticas. El ensayo local emula el proveedor y permite avanzar con la integración de escritorio.
