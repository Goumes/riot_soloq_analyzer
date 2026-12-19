## 1. Aislamiento

- [x] 1.1 Mapear las rutas privadas y probar en el Worker identidad ausente, identidad ajena, origen incorrecto, almacenamiento por perfil, exportación y minimización en errores y registros.
- [x] 1.2 Probar correlación, autenticación e idempotencia del callback del puente con datos sintéticos. Corregir las desviaciones confirmadas con una prueba de regresión por caso.

## Alcance del archivo

Los tres requisitos comprobados en 1.1 y 1.2 ya coinciden con las especificaciones vigentes. El 19 de diciembre de 2026 el responsable trasladó el ensayo 2.1 de perfiles alojados al [roadmap](../../../../docs/rewrite-roadmap.md#trabajo-fuera-de-la-cola). Queda sin ejecutar y fuera del alcance verificado. El servicio de sincronización de Riot autoriza instalaciones para consultar Riot y conserva su propia evidencia.

## Evidencia y continuidad

- **Reejecución en el corte de reconciliación.** En la build del árbol local sobre `f5dd1d6`, `node experiments/desktop-security/check-callback.mjs` pasó 14 casos HTTP con Miniflare y D1 en memoria. Comprobó identificador faltante y cruzado, finalización concurrente, resultado terminal único y dos perfiles ajenos intactos. El delta de interoperabilidad incorpora el `run_id` obligatorio.

- Worker de producción en `5cf05c7` con dos identidades sintéticas. La matriz pasó en 22 patrones de ruta y verificó `no-store` en 87 respuestas. Las dos cuentas recuperaron su propia partida con ID coincidente, contexto y exportación. Se verificaron los errores de almacenamiento y proveedor con datos privados sintéticos y cero conexiones salientes. [Guion y resultados](../../../../experiments/desktop-security/README.md)
- Los callbacks concurrentes dieron un solo resultado con el stream y la reconciliación retenidos. La ruta de herramientas exige `run_id`, que el puente actual y el de `v1.9.0` ya envían. El Worker resuelve propietario, perfil, conversación y mensaje asistente de forma unívoca. El cierre conserva en una misma transacción el mensaje y el identificador de proveedor del resultado ganador. Los reintentos devuelven el estado terminal guardado.
- Pasaron 75 pruebas Node dirigidas, 59 Python, typecheck, lint y la validación OpenSpec. El Worker compilado y aislado con Miniflare pasó 14 comprobaciones HTTP. Incluyeron autorización ausente e incorrecta, identificadores ausentes o cruzados, cabecera de selección ajena al turno, colisión histórica, dos cierres concurrentes y repetición. Se conservaron los mensajes de los otros dos perfiles y hubo cero solicitudes salientes. Reproduce el ensayo con `npm run build` y `node experiments/desktop-security/check-callback.mjs`. [Guion Worker](../../../../experiments/desktop-security/check-callback.mjs) · [Evidencia puente y stream](../../../../experiments/desktop-web/evidence/f004b5f-wsl2-callback-first.json)
