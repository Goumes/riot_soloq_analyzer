# Tasks

## 1. Revisión por texto

- [x] 1.1 Vincular anotaciones y conversaciones por perfil, partida e instante. Documentar la versión y probar en SQLite dos perfiles con los mismos identificadores, vínculos opcionales, datos antiguos y restauración completa y segmentada sin vídeo.
- [x] 1.2 Integrar sugerencias bajo demanda, marcado libre y conversación por jugada en la ficha y el ejercicio. Probar con teclado la selección de 12:34 sin evento, el avance del reloj con borrador abierto, una cronología incompleta y el retorno a la conversación sin alterar el desfase del vídeo local.
- [x] 1.3 Seleccionar antecedentes por pregunta o ejercicio. Inspeccionar el turno con proveedor simulado ante una duda visual sin imágenes, una hipótesis, una conclusión confirmada y una referencia corregida. Verificar enlaces al instante, exclusión de conversaciones irrelevantes y ajenas, una única inferencia incluso sin antecedentes y cero al navegar o reabrir. Comprobar que una propuesta pendiente o rechazada conserva el plan.

## 2. Repetición oficial

- [ ] 2.1 Implementar y documentar el acceso local restringido a Replay API. Registrar revisión de las políticas de Riot y ensayo en Windows con cuenta estándar. Probar certificado inválido, API desactivada, partida discordante, identificación manual y sesión en curso. Mantener el acceso desactivado donde falte verificación.
- [ ] 2.2 Enlazar reloj, pausa, salto y reanudación con los puntos de revisión. Probar pérdida de conexión y cambio de perfil, conservar la consulta manual y comprobar que cerrar la repetición vinculada y volver a SoloQ Lab no solicita partidas a Riot, incluso tras un minuto con la opción activa.

## 3. Capturas opcionales

- [ ] 3.1 Preparar en memoria la selección de ventana, instantes y miniaturas con aviso de consumo. Probar en Windows cero a tres capturas, rechazo de una cuarta, restauración de la reproducción, ventana inválida, cancelación y cambio de perfil. Verificar que ninguna de estas acciones invoca al Coach.
- [ ] 3.2 Extender el contrato del puente y documentar límites y eliminación local. Probar con fixtures TypeScript y Python capacidad desconocida, adjunto inválido, descarte parcial, réplica textual, desconexión, recuperación única y respuesta tardía. Verificar ausencia de imágenes en registros, caché persistente, historial y copias.
  - Extender el visor y la validación de fuentes del turno. Verificar que se pueden citar los instantes enviados, se rechazan capturas descartadas o de otro perfil y se conserva la referencia sin imagen tras restaurar.

## 4. Verificación integrada

- [ ] 4.1 Recorrer en Windows una revisión guiada y otra libre. Comparar la misma pregunta sintética con cero, una y tres capturas en el mismo modelo. Registrar SHA, entorno, solicitudes, bytes y consumo comunicado o ausente. Verificar aislamiento y reversión con revisión independiente, typecheck, lint, pruebas web, build antes de E2E, suite Python del puente y `npm run spec:check`.

## Revisión por texto integrada · 1.1–1.3

Tras la aceptación de r4 y el archivo de `validate-strategic-outcomes`, la [PR #73](https://github.com/Goumes/riot_soloq_analyzer/pull/73) integró `99736703bdff0b6fd671ffd8d7c996057ca80aed` en `develop` como `d775876a1c6700deb34618f36f4e77ce5bc66630`. Tras el avance rápido se comprobó que ambos commits tienen el mismo árbol Git. Pasaron [Validar web](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50802828757) y [Validar OpenSpec](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50802828696).

Pruebas del candidato `9973670` en Linux x64, Node 22.23.4, Python 3.12.11 y datos sintéticos.

- 1.1. `web/tests/personal-records.test.ts` restaura en SQLite un turno confirmado con versión del ejercicio en ambas copias. Una respuesta en conflicto se rechaza. `web/tests/chat.test.ts` comprueba perfiles con el mismo identificador, nota en el segundo cero y lectura sin evento ni vídeo. Véase [el formato de los vínculos](design.md#adelanto-de-texto-en-rama-independiente).
- 1.2. En la ficha, abrir Vídeo y fijar un instante manual, desde el vídeo local, desde una nota o desde las sugerencias verificadas. En el ejercicio, abrir una partida desde la práctica o consultar las jugadas ya vinculadas. La selección local no requiere inferencia. Pedir la priorización al Coach envía la pregunta.
- 1.3. `web/tests/chat.test.ts` inspecciona el turno simulado con información visual ausente, antecedentes filtrados, hipótesis, confirmación y evidencia corregida. Verifica la recuperación de la solicitud, la ausencia de inferencias por navegación y la conservación del plan. La revisión independiente detectó riesgos en el origen de la confirmación, las colisiones al restaurar, la vigencia de fuentes y la carga inicial de hilos. Se corrigieron los cuatro.
- `npm run quality -- af25733`, `npm run typecheck`, `npm run lint`, `npm test` (312 pruebas web y 5 de repositorio), `npm run build` y `python -m unittest discover -s tests` (62 pruebas). El proveedor simulado verifica el contexto enviado. La evaluación personal en Windows, la Replay API y las capturas siguen pendientes.
- `npm run test:e2e` tras la compilación, 44 pruebas correctas con Chromium y Wrangler local. `web/e2e/replay-review.spec.ts` verifica 12:34 por teclado, desfase de 12 s, avance del reloj simulado con borrador abierto y reapertura sin inferencia. `npm run spec:check` validó 17 elementos activos y 32 archivados.

Retomar en 2.1 con la revisión de las políticas de Riot, la verificación de la sesión y el ensayo con cuenta estándar en Windows. El control y las capturas siguen desactivados hasta verificar sus respectivos requisitos.

## Control de la repetición · avance de 2.1 y 2.2

Rama `feature/replay-control`, base `abffbac`, implementación `6a6c6bd449d2798fde217e1509a12e6e2ecf2b04`. En Linux x64 con Node 22.23.4 pasaron quality, typecheck, lint, 321 pruebas web, 5 de repositorio, 9 de entrega, build antes de las 45 pruebas de Chromium y spec:check (17 activos y 32 archivados). El ensayo de navegador usa el mismo código web compilado con respuestas sintéticas. La conexión TLS, el proceso y los errores de certificado se simularon. Ninguna prueba local acredita una sesión de League of Legends.

- 2.1. El transporte de escritorio fija dirección, recurso, confianza y límites. No se distribuye ni se registra un verificador Windows. El servidor exige partida terminada, perfil activo y vínculo vigente. La revisión independiente señaló el riesgo de cambio de proceso antes de escribir en TLS y de sustitución del vínculo por una petición demorada. El transporte exige comprobar el propietario del socket antes de enviar y el servicio invalida operaciones anteriores al cambio de sesión. Véase `web/tests/replay-control.test.ts`.
- 2.2. La ficha admite vinculación, confirmación manual solo si falta el identificador, reloj, pausa, reanudación, salto al punto seleccionado y marcado sin desfase. `web/e2e/replay-review.spec.ts` comprueba la desconexión y cero inferencias. La revisión reprodujo una consulta al perder el foco dos veces durante la desconexión. `web/tests/history-return.test.ts` cubre la exclusión hasta el primer regreso visible con foco y la recuperación del comportamiento habitual.
- Ambas tareas siguen abiertas. Seguir el [protocolo de Windows y Riot](windows.md) para confirmar la auditoría de la función, verificar modo, instancia y certificado en la versión instalada, incorporar el adaptador y ensayar en una cuenta estándar. Mientras falte evidencia, mantener el acceso desactivado. Las capturas y su envío dependen de la ventana verificada y de acreditar la capacidad del transporte y del modelo.
