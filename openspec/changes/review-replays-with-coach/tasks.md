# Tasks

## 1. Revisión por texto

- [ ] 1.1 Vincular anotaciones y conversaciones por perfil, partida e instante. Documentar la versión y probar en SQLite dos perfiles con los mismos identificadores, vínculos opcionales, datos antiguos y restauración completa y segmentada sin vídeo.
- [ ] 1.2 Integrar sugerencias bajo demanda, marcado libre y conversación por jugada en la ficha y el ejercicio. Probar con teclado la selección de 12:34 sin evento, el avance del reloj con borrador abierto, una cronología incompleta y el retorno a la conversación sin alterar el desfase del vídeo local.
- [ ] 1.3 Seleccionar antecedentes por pregunta o ejercicio. Inspeccionar el turno con proveedor simulado ante una duda visual sin imágenes, una hipótesis, una conclusión confirmada y una referencia corregida. Verificar enlaces al instante, exclusión de conversaciones irrelevantes y ajenas, una única inferencia incluso sin antecedentes y cero al navegar o reabrir. Comprobar que una propuesta pendiente o rechazada conserva el plan.

## 2. Repetición oficial

- [ ] 2.1 Implementar y documentar el acceso local restringido a Replay API. Registrar revisión de las políticas de Riot y ensayo en Windows con cuenta estándar. Probar certificado inválido, API desactivada, partida discordante, identificación manual y sesión en curso. Mantener el acceso desactivado donde falte verificación.
- [ ] 2.2 Enlazar reloj, pausa, salto y reanudación con los puntos de revisión. Probar pérdida de conexión y cambio de perfil, conservar la consulta manual y comprobar con una señal simulada que cerrar la repetición vinculada no solicita partidas a Riot. Repetir con el detector real si está habilitado.

## 3. Capturas opcionales

- [ ] 3.1 Preparar en memoria la selección de ventana, instantes y miniaturas con aviso de consumo. Probar en Windows cero a tres capturas, rechazo de una cuarta, restauración de la reproducción, ventana inválida, cancelación y cambio de perfil. Verificar que ninguna de estas acciones invoca al Coach.
- [ ] 3.2 Extender el contrato del puente y documentar límites y eliminación local. Probar con fixtures TypeScript y Python capacidad desconocida, adjunto inválido, descarte parcial, réplica textual, desconexión, recuperación única y respuesta tardía. Verificar ausencia de imágenes en registros, caché persistente, historial y copias.
  - Extender el visor y la validación de fuentes del turno. Verificar que se pueden citar los instantes enviados, se rechazan capturas descartadas o de otro perfil y se conserva la referencia sin imagen tras restaurar.

## 4. Verificación integrada

- [ ] 4.1 Recorrer en Windows una revisión guiada y otra libre. Comparar la misma pregunta sintética con cero, una y tres capturas en el mismo modelo. Registrar SHA, entorno, solicitudes, bytes y consumo comunicado o ausente. Verificar aislamiento y reversión con revisión independiente, typecheck, lint, pruebas web, build antes de E2E, suite Python del puente y `npm run spec:check`.
