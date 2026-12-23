# Tasks

## 1. Revisión por texto

- [x] 1.1 Vincular anotaciones y conversaciones por perfil, partida e instante. Documentar la versión y probar en SQLite dos perfiles con los mismos identificadores, vínculos opcionales, datos antiguos y restauración completa y segmentada sin vídeo.
- [x] 1.2 Integrar sugerencias bajo demanda, marcado libre y conversación por jugada en la ficha y el ejercicio. Probar con teclado la selección de 12:34 sin evento, el avance del reloj con borrador abierto, una cronología incompleta y el retorno a la conversación sin alterar el desfase del vídeo local.
- [x] 1.3 Seleccionar antecedentes por pregunta o ejercicio. Inspeccionar el turno con proveedor simulado ante una duda visual sin imágenes, una hipótesis, una conclusión confirmada y una referencia corregida. Verificar enlaces al instante, exclusión de conversaciones irrelevantes y ajenas, una única inferencia incluso sin antecedentes y cero al navegar o reabrir. Comprobar que una propuesta pendiente o rechazada conserva el plan.

## 2. Repetición oficial

- [ ] 2.1 Implementar y documentar el acceso local restringido a Replay API. Registrar revisión de las políticas de Riot y ensayo en Windows con cuenta estándar. Probar certificado inválido, API desactivada, partida discordante, identificación manual, sesión en curso, espectador y cambio de modo durante TLS. Mantener el acceso desactivado donde falte verificación.
- [ ] 2.2 Enlazar reloj, pausa, salto y reanudación con los puntos de revisión. Probar pérdida de conexión y cambio de perfil, conservar la consulta manual y comprobar que cerrar la repetición vinculada y volver a SoloQ Lab no solicita partidas a Riot, incluso tras un minuto con la opción activa.
- [x] 2.3 Gestionar automáticamente la activación temporal de Replay API desde la ficha del candidato. Verificar en Windows con cuenta estándar el ajuste previo activo, desactivado o ausente, conflicto, cierre, cambio de perfil, recuperación y conservación del resto del archivo.
- [ ] 2.4 Abrir desde la ficha con el cliente de League ya iniciado. Validar cuenta, región, partida, cliente inactivo, metadatos, descarga única y apertura. Diferenciar caducidad de fallo, cancelar al salir, restituir el ajuste y probar en Windows con y sin descarga. Documentar las operaciones para Riot y mantener el control separado.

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

La [PR #80](https://github.com/Goumes/riot_soloq_analyzer/pull/80) integró el avance en `f0ae95425777a10cec482f12291ddff07e88e765`. El árbol coincide con `29140db` tras actualizar develop. Pasaron [Validar web](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50806227728) y [Validar OpenSpec](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50806227732). La [comprobación inicial del responsable](windows.md#comprobación-inicial-del-responsable) observó el puerto abierto con la opción a cero. Entregar siempre comandos completos de PowerShell o un ejecutable para repetir los ensayos del equipo Windows.

## Preparación independiente · avance de 3.1 y 3.2

Rama `feature/replay-frames`, implementación `bd839683e307691d520b8938ebd0aec5e43c221f` sobre el contenido de la PR #80. Linux x64, Node 22.23.4, Python 3.12.11 y búferes sintéticos. Pasaron quality, typecheck, lint, 326 pruebas web, 5 de repositorio, 9 de entrega, build antes de las 45 de Chromium, 63 de Python, Ruff en los archivos Python modificados y spec:check (17 activos y 32 archivados).

- 3.1. `web/tests/replay-frames.test.ts` prueba cero a tres instantes, rechazo de una cuarta captura, ventana inválida, reloj erróneo, restauración, retirada y borrado. La revisión independiente detectó retención durante una verificación tardía, posible reutilización de una instancia perdida y una restauración innecesaria al cancelar. Se corrigieron y se revisó el resultado. Se exigen búferes propios sin vistas parciales. Falta probar en Windows el capturador de ventana, la selección y las miniaturas en pantalla, el aviso de consumo y el envío confirmado. El paquete no contiene un capturador.
- 3.2. El esquema local de Codex CLI 0.169.1 generado con `codex app-server generate-json-schema` distingue las modalidades de entrada del catálogo y el tipo de entrada visual. El catálogo del puente mantiene el soporte desconocido separado del negativo. El transporte declara las imágenes desactivadas. `web/tests/chat.test.ts` y `tests/test_coach_bridge.py` prueban la compatibilidad con el texto y el rechazo de adjuntos sin inferencia. Antes de activar la transferencia hay que verificar de extremo a extremo el formato efímero, su presupuesto dentro del límite del puente, la redacción de errores, las referencias visuales y la recuperación sin reenvío. Mantener la tarea abierta hasta ensayar el contrato completo y las copias sin imágenes.

## Contrato de imágenes en memoria · avance de 3.2

En `feature/replay-visual-contract`, implementación `0af0ff4c607f2fbd4bcf693cb4095f01e21b49b0`, Linux x64, Node 22.23.4 y Python 3.12.11, se ensayó el [formato visual](design.md#ensayo-del-formato-visual-de-32) sin conexión a Riot ni al proveedor. Desde la raíz, `python -m experiments.desktop-coach.replay_images_check` comprueba tres imágenes sintéticas de 1920 × 1080 reducidas a 480 × 270, segundos 0, 754 y 900, 1 555 340 bytes de JSON de adjuntos. Quedan 444 660 bytes para el resto del cuerpo. Esta medición no acredita consumo de inferencia ni legibilidad.

Pasaron typecheck, lint, quality, 330 pruebas web, 9 de entrega, 66 del puente y Ruff sobre los archivos Python nuevos. La revisión independiente reprodujo la retención de píxeles al cancelar durante una inspección tardía y la interrupción del borrado tras transferir una miniatura. Se corrigieron y cubrieron ambos casos en `web/tests/replay-frames.test.ts`. Las pruebas de Python rechazan datos malformados, campos extra, tiempos discordantes y excesos de tamaño.

3.2 queda abierta. El servicio sigue rechazando imágenes. Para conectar el formato faltan la autorización de fuentes por turno, el visor y la restauración, el control del cuerpo completo, el aislamiento de hilos y las pruebas de recuperación y de errores sin datos visuales. La activación en Windows mantiene las condiciones de 2.1 y 3.1.

## Comprobaciones externas de 2.1

El [ensayo TLS](windows.md#resultado-del-ensayo-tls-en-windows) con el protocolo de `3fce1cc` confirmó en Windows una conexión con la raíz esperada, propietario local e instancia estable. La línea de inicio resultó vacía o inaccesible y [los dos archivos](windows.md#resultado-con-dos-archivos) dieron el mismo resultado con `ed1dcaf`. Se descartan esas vías para acreditar el modo en este equipo. Los SHA identifican los protocolos manuales.

El [ensayo manual de pausa y retroceso](windows.md#lectura-de-pausa-y-retroceso-verificada-en-windows) con el bloque de `b165179` en Windows PowerShell 5 confirmó dos lecturas HTTP 200 en pausa, retroceso de al menos 30 segundos e instancia estable. Se cierra este ensayo de lectura. La pausa y el salto se hicieron en el reproductor oficial.

2.1 y 2.2 siguen abiertas. Retomar con una señal de modo independiente y compatible con la versión instalada. El retroceso del reloj no sustituye esta comprobación. Tras verificar el modo y la identidad, ensayar los controles en la aplicación y medir las solicitudes al regresar al cabo de un minuto.

## Exclusión de juego en curso y espectador · avance de 2.1

En `feature/replay-mode`, `f4b17b1276d3bfcc2ec63d70f489c487d0528be1`, Linux x64, Node 22.23.4 y PowerShell 7.4.19, pasaron quality, typecheck, lint, 334 pruebas web, 5 de repositorio, 9 de entrega y los ocho casos de `./desktop/check-replay-mode.ps1 -SelfTest`. El host exige tres señales explícitas de la misma inspección y vuelve a comprobarlas tras validar el propietario TLS. Se simularon cambios de modo antes del primer GET, de la confirmación y del POST. La revisión independiente reprodujo una captura durante una transición a espectador y detectó el riesgo de recorrer un directorio enlazado antes de validarlo. Se corrigieron y revisaron ambos casos. Se prueba el bloqueo de la captura y la restauración al perder el modo.

2.1 sigue abierta. Falta ejecutar el [diagnóstico de arranque](windows.md#indicios-de-arranque-con-el-juego-cerrado) en Windows, comprobar una fuente fiable vinculada al proceso y contrastar los tres modos y la versión. No se distribuye verificador ni se activa el acceso. Las demás condiciones de Windows y del portal siguen vigentes.

## Comprobación de conexión del 23 de diciembre de 2026

Avance parcial de 2.1 en `feature/replay-connection-check`, desde `202d4fc`, separado de la PR #95. Código `a206f261e89ef3257e854c526ad1f3388dddb9d0`. La [prueba del candidato](windows.md#comprobación-desde-la-ficha-del-candidato) solo ofrece un diagnóstico a petición del jugador. Sin acceso a playback, capturas ni inferencias. El jugador confirma `Approved` general y pide continuar el desarrollo sin esperar avisos. No consta una revisión específica de esta función.

- Linux x64, Node 22.23.4 y PowerShell 7.4.19. Pasaron typecheck, lint, 334 pruebas web, 5 de repositorio, 9 de entrega, build y los tres escenarios de Chromium de `replay-review.spec.ts`. El escenario nuevo comprueba que no hay sondeo y que una validación TLS simulada no activa controles. Pasaron quality y la validación OpenSpec.
- Tras compilar, `node --experimental-transform-types experiments/desktop-replay/connection.mjs` ejercita el servicio HTTP local con SQLite temporal, dos perfiles sintéticos con la misma partida y diagnóstico simulado. Bloquea perfil inactivo u omitido, partida ausente y parámetros adicionales. Filtra la salida, limita concurrencia y conserva el control desactivado al reabrir.
- La revisión independiente señaló que cerrar TLS antes de la segunda inspección podía provocar un falso fallo de propietario. Se conserva el canal hasta terminarla. `pwsh -NoProfile -File experiments/desktop-replay/connection-tls.ps1` prueba el mismo validador en loopback con raíz sintética, IP incorrecta y raíz ajena. Solo se aceptó la cadena esperada, sin recibir datos de aplicación. Se contrastó la huella pública de Riot con la del ensayo anterior.
- En Windows el diagnóstico de arranque se detuvo antes de leer registros. No se encontraron las tres carpetas en la ubicación probada. Con el cliente abierto tampoco se obtuvo una ruta única por proceso. El script ahora informa de la etapa sin publicar rutas ni filas parciales. Pasaron los ocho casos de `-SelfTest`.

Ni TLS ni registros editables acreditan el modo. Quedan abiertas 2.1 y 2.2 hasta verificar versión, modo y propietario de la misma instancia, contrastar la partida y ensayar el control y la vuelta tras más de un minuto sin actualización de historial ni llamadas al Coach. Mantener el borrador sin auto-merge y no iniciar capturas.

### Preparación temporal del 23 de diciembre de 2026

Código `2aee794d7ba1ae3f157833ab91f4b0f5af63c7e4`. El jugador eligió gestión automática. El candidato conserva una opción activa y revierte su propia activación al salir de la revisión. El diagnóstico de esquema queda separado del producto. En el clon conjunto de ensayo, el jugador verificó TLS en la ficha de Windows. La primera consulta aislada de OpenAPI no mostró las operaciones de replay y se desconoce el valor efectivo de la opción en esa ejecución.

En Linux x64 con Node 22.23.4 pasaron 35 pruebas de configuración, esquema, transporte, control y fotogramas. Tras compilar se probaron `settings-ui.mjs` y `connection.mjs` con Chromium, servicio local, SQLite temporal y League simulado. Se verificaron la petición restringida al perfil y la partida, el cambio temporal, la restauración explícita y tras recargar, y la independencia entre TLS y control. PowerShell 7.4.19 ejecutó el reemplazo y el rechazo de una edición concurrente en archivos sintéticos. La revisión independiente motivó proteger la fase previa al envío HTTP y reforzar la comprobación de escrituras concurrentes. Se cubrió también la llegada de una orden de salida antes que su preparación.

Pasaron typecheck, lint, 334 pruebas web, cinco de repositorio y OpenSpec (18 elementos activos y 32 archivados). En la rama de la PR pasaron también quality y los tres escenarios de Chromium de replay-review tras compilar. En el [ensayo real de Windows](windows.md#resultado-de-preparación-y-contrato-en-windows) se observó la opción activa, el contrato de reproducción y el aviso de restauración. Los campos declarados no distinguen espectador, partida en curso y repetición descargada. El jugador confirmó el valor 0 al cerrar y las siete pruebas sintéticas en Windows con cuenta estándar. Se completa 2.3 para el candidato. Mantener abiertas 2.1 y 2.2 y la PR #96 en borrador sin auto-merge. El siguiente paso es comprobar si el esquema adicional aporta una señal documentada de modo sin incorporar rutas nuevas al producto.

En Linux x64 con Node 22.23.4, la versión ampliada del diagnóstico pasó 36 pruebas en `29d41d2ffae88fcb87a8ca69a01573a2697bf6a0`. Se verificó también la restauración diferida al primer reintento de 15 segundos con el juego simulado cerrado. [En CI](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/51327007838) seis casos con archivos temporales devolvieron indisponibilidad incluso antes de la escritura. Se usa una carpeta temporal canónica en las pruebas para evitar diferencias de rutas en el agente Windows, sin cambiar las protecciones del candidato.


### Solicitud de apertura desde SoloQ Lab

La petición del jugador amplía la apertura manual de 2.3 con la tarea 2.4. La [prueba del cliente y la nota para Riot](windows.md#abrir-desde-la-ficha-con-el-cliente-de-league-iniciado) delimitan las operaciones del candidato. La League Client API se emplea para la apertura de la partida terminada que el jugador elige. La Replay API del juego sigue sin recibir comandos de reproducción. La aceptación de watch no identifica el proceso del juego ni habilita controles.

La revisión independiente detectó un posible cambio de cuenta durante la descarga y la pérdida del aviso de restauración pendiente tras fallar la apertura. Se comprueba de nuevo la cuenta antes de preparar la API y de abrir. La recuperación pendiente y el conflicto tienen prioridad sobre el error de apertura. Se probaron también cancelación antes de la preparación y respuestas anticipadas.

En `3cf74b3e707b39f080a56ac8512c27ffec74a8a3`, Linux x64 y Node 22.23.4, pasaron build, typecheck, lint, 334 pruebas web, cinco de repositorio, nueve de entrega y OpenSpec. Pasaron también quality y los tres escenarios Chromium de replay-review tras compilar. Pasaron las 23 pruebas de configuración, esquema y apertura con `node --experimental-test-isolation=none --test experiments/desktop-replay/{settings,schema,launch}.test.mjs`. En Chromium con SQLite temporal, `node --experimental-transform-types experiments/desktop-replay/settings-ui.mjs` verificó ausencia de solicitudes al entrar, indisponibilidad, una descarga, una solicitud de apertura, restauración y preparación manual. Con un servidor HTTPS sintético de loopback se comprobó que no se transmitieron datos de aplicación ante certificado ajeno o propietario incorrecto y que dos solicitudes válidas reutilizaron una conexión verificada.

2.4 abierta hasta contrastar el cliente real con y sin descarga, caducidad y restauración en Windows. El instalador no incorpora la apertura. Conservar 2.1 y 2.2 pendientes de la verificación independiente del modo y de la instancia.

[Primera apertura en Windows](windows.md#primera-apertura-desde-soloq-lab) confirmada para una repetición disponible en disco. La siguiente verificación de 2.1 y 2.4 distingue la aceptación de watch de la indicación posterior del cliente con versión estable. Sin ampliar rutas, registrar solo el mensaje de la ficha. La prueba de una descarga real sigue pendiente de una SoloQ disponible sin descargar.
