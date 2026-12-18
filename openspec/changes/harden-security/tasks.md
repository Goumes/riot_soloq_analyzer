## 1. Aislamiento

- [x] 1.1 Mapear las rutas privadas y probar en el Worker identidad ausente, identidad ajena, origen incorrecto, almacenamiento por perfil, exportación y minimización en errores y registros.
- [x] 1.2 Probar correlación, autenticación e idempotencia del callback del puente con datos sintéticos. Corregir las desviaciones confirmadas con una prueba de regresión por caso.

## 2. Verificación alojada diferida

Los tres deltas de aislamiento, correlación y contrato de herramientas reflejan la implementación verificada en 1.1 y 1.2 y ya figuran en las specs vigentes. Al archivar, contrastar los requisitos existentes para evitar duplicados. Se retoma 2.1 al aprobar una modalidad alojada de perfiles. Este ensayo no bloquea la integración ni la entrega local. Las tareas 1.1 y 1.2 remiten a la evidencia por entorno que figura abajo.

- [ ] 2.1 Preparar un ensayo de acceso y separación de datos con dos cuentas. Ejecutarlo en un entorno alojado expresamente autorizado y conservar evidencia anonimizada de acceso, aislamiento y recuperación del perfil.

## Evidencia y continuidad

- **Reejecución en el corte de reconciliación.** En la build del árbol local sobre `f5dd1d6`, `node experiments/desktop-security/check-callback.mjs` pasó 14 casos HTTP con Miniflare y D1 en memoria. Comprobó identificador faltante y cruzado, finalización concurrente, resultado terminal único y dos perfiles ajenos intactos. El delta de interoperabilidad incorpora el `run_id` obligatorio.

- Worker de producción en `5cf05c7` con dos identidades sintéticas. La matriz pasó en 22 patrones de ruta y verificó `no-store` en 87 respuestas. Las dos cuentas recuperaron su propia partida con ID coincidente, contexto y exportación. Se verificaron los errores de almacenamiento y proveedor con datos privados sintéticos y cero conexiones salientes. [Guion y resultados](../../../experiments/desktop-security/README.md)
- Los callbacks concurrentes dieron un solo resultado con el stream y la reconciliación retenidos. La ruta de herramientas exige `run_id`, que el puente actual y el de `v1.9.0` ya envían. El Worker resuelve propietario, perfil, conversación y mensaje asistente de forma unívoca. El cierre conserva en una misma transacción el mensaje y el identificador de proveedor del resultado ganador. Los reintentos devuelven el estado terminal guardado.
- Pasaron 75 pruebas Node dirigidas, 59 Python, typecheck, lint y la validación OpenSpec. El Worker compilado y aislado con Miniflare pasó 14 comprobaciones HTTP. Incluyeron autorización ausente e incorrecta, identificadores ausentes o cruzados, cabecera de selección ajena al turno, colisión histórica, dos cierres concurrentes y repetición. Se conservaron los mensajes de los otros dos perfiles y hubo cero solicitudes salientes. Reproduce el ensayo con `npm run build` y `node experiments/desktop-security/check-callback.mjs`. [Guion Worker](../../../experiments/desktop-security/check-callback.mjs) · [Evidencia puente y stream](../../../experiments/desktop-web/evidence/f004b5f-wsl2-callback-first.json)
- **Bloqueo.** La comprobación de proveedor alojado requiere un Worker y una D1 de prueba aislados en una cuenta autorizada, con dos identidades sintéticas. El servicio de sincronización de Riot autoriza instalaciones para consultar Riot. La prueba pendiente corresponde al acceso alojado a perfiles.
