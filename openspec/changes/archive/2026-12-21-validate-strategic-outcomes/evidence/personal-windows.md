# Prueba personal de Windows · 2.1

SoloQ Lab 2.0.0, host Tauri 0.1.0, commit `24c96a7628d415ee8cf7d8854ebd863b0ddbb995` de `develop`. [Compilación Windows 2025 x64](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50547591294). El candidato de [escritorio local](../../../../../docs/desktop-local.md#abrir-la-build-comprobada-por-ci) conserva los perfiles en el almacén de candidatos. Antes de abrirlo sobre un perfil existente, exportar una copia v3 desde la versión anterior.

## Identidad y controles

El [job de escritorio](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50547591294/job/155969188705) pasó en Windows 10.0.26100.0 x64 con Node 22.24.0. Incluyó pruebas nativas, DPAPI, revisión de partida y descarga de respaldo en WebView2, reapertura y recuperación del almacén, puente del Coach, Riot simulado en el mismo perfil y revisión, exportación y vídeo con Worker aislado.

| Elemento | SHA-256 |
| --- | --- |
| [Artefacto original](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50547591294/artifacts/17333538241) con retención de 14 días | `6ba2a97e7b9f949281b3c6f49569c5ef43f5162ac29808fb63394aba791fe3d7` |
| `soloq-lab-desktop.exe` | `468c3a7d6ca9149e81639be1202620d1b592a21fdf645a79cbd00042e4384514` |
| ZIP de prueba local `.tools/SoloQ-Prueba-24c96a7.zip` | `226f9ce152852ef3103c85cfad2e577b57d39d0e44149905cbaa3eca9fe59219` |

Se contrastaron el resumen del artefacto con GitHub y los 27 archivos con el manifiesto. El ZIP de prueba agrega fuentes de ese commit, instrucciones y un lanzador local. Se comprobaron los 319 archivos enumerados en `huellas.json` tras extraer el ZIP. En Linux x64 con Node 22.23.4 y las dependencias web locales, el servicio extraído abrió dos veces un almacén SQLite temporal y devolvió HTTP 200 para Inicio y `/api/health` en ambos arranques. La primera edición requería WebView2, Node 22 x64 desde 22.20, Python 3.12 con `py` e Internet durante la preparación.

## Cobertura

Los ensayos de [sincronización 2.5](../../2026-12-19-load-match-history-on-demand/verification.md) y [entrenamiento 3.4](../../2026-12-19-personalize-training-loop/verification.md) cubren variantes sintéticas en los entornos y commits allí indicados. El [ensayo de instalación y recuperación](windows.md) pertenece a la versión anterior. La [matriz](../../../../../docs/audit/strategic-evidence.md) mantiene separados los criterios de aceptación individual, distribución y utilidad sostenida.

### Comprobación de accesibilidad en Chromium

En Linux x64 y Node 22.23.4, Playwright ejecutó sobre la interfaz extraída del ZIP y el servidor de pruebas local tres casos de [ux.spec.ts](../../../../../web/e2e/ux.spec.ts) con perfiles sintéticos y ventana inicial de 720 × 500 CSS px. Pasaron 3/3 con el filtro `el teclado queda|acuerdo personal en Inicio|Plan abre evidencia`. Se comprobaron teclado, retorno del foco, corrección y persistencia de la respuesta, cambio de perfil, revisión y apertura de evidencias.

Los primeros intentos usaban selectores de la vista amplia. Para reproducir la variante compacta, abrir «Abrir menú» con Enter antes de ir a Mis partidas, esperar «Respuesta guardada.» en el ejercicio y comprobar la etiqueta de la cuenta en la región «Tu perfil de jugador» al cerrarse el menú. Se adaptó una copia temporal de la prueba. El tamaño reducido solo comprueba la redistribución del contenido y las interacciones ensayadas.

## Incidencia de arranque y revisión r2

El responsable intentó abrir la primera edición en Windows. Esperaba llegar a Inicio. El verificador encontró Node 20.11.1 y detuvo el lanzador antes de abrir el almacén. Queda bloqueada la aceptación de 2.1 hasta repetir el arranque y completar el recorrido.

La revisión local `.tools/SoloQ-24c96a7-r2.zip` tiene SHA-256 `dff96cafe8e1953221fb3bcbbfb284e6b616c02b3056704ca0e9b4e2736fa23b`. Mantiene la aplicación de `24c96a7`. El lanzador invoca explícitamente el Node incluido tanto para verificar como para abrir la aplicación. Conserva el Node del equipo y prescinde de instalaciones durante el arranque.

- Node 22.23.5 x64 procede del ZIP oficial verificado con [SHASUMS256](https://nodejs.org/dist/v22.23.5/SHASUMS256.txt). Python 3.12.10, sus dependencias y Codex 0.169.1 proceden del [instalador RC.6 verificado](comparison.md). Se excluyeron el puente anterior y su configuración. La revisión usa el puente del candidato.
- En Linux x64 se contrastaron los 2.953 archivos del ZIP, las rutas de los ejecutables y las importaciones del puente con Python 3.12. Con Node 22.23.4 el servicio extraído respondió HTTP 200 para Inicio y salud en dos arranques sobre un perfil temporal sin instalar dependencias. Sigue pendiente el arranque nativo de r2 en Windows con WebView2.

## Corrección del Coach · r3

El responsable pudo conversar con el Coach y pidió configurar un ejercicio. Recibió solo texto. Inicio y Evolución no mostraban el nuevo seguimiento. No se conserva contenido del perfil. El puente y la API bloqueaban también las propuestas pendientes. La sincronización de r2 utilizaba la credencial local del candidato y se comunicó un rechazo de Riot.

La revisión `e79ca224a4a643b58db32874020afaaa0e56c4f0` permite preparar objetivos y planes. La decisión exige el origen local, la sesión del WebView, un turno completado para activar, el perfil y la versión de la propuesta. Un turno interrumpido descarta sus borradores de entrenamiento. La revisión independiente señaló el riesgo de un rol incompatible, los borradores interrumpidos y la presentación y trazabilidad de las fuentes. Se corrigieron y se añadieron pruebas dirigidas.

La [lectura tras una baja](../../../../../web/lib/domain/post-kill.ts) cuenta por partida y plazo las bajas propias verificables seguidas de muerte, las supervivencias y las exclusiones. Los [casos de prueba](../../../../../web/tests/coach-context.test.ts) cubren límites de 10, 15 y 30 segundos, muertes compartidas, empates, ventanas truncadas y datos ausentes. El resultado es descriptivo. La [prueba de conversación](../../../../../web/tests/chat.test.ts) recupera el ejercicio aceptado en otro hilo. Los acuerdos cualitativos se revisan con declaraciones. Los cuantitativos conservan su referencia y la cobertura de su medida.

En Linux x64 con Node 22.23.4 y Python 3.12.11 pasaron tipos, lint, 309 pruebas web, 62 del puente, calidad y OpenSpec. Tras compilar desde una extracción limpia, `node --experimental-transform-types experiments/desktop-riot/sync.mjs` comprobó con datos sintéticos la propuesta, el rechazo de la decisión desde el puente, el control de versión, la confirmación repetida, la interrupción y la reapertura.

En Chromium la primera pasada local agotó la espera de Inicio en el último escenario. La compilación limpia de `e79ca22` pasó los 42 escenarios con `npm run test:e2e`, incluidos el cambio de perfil durante el guardado y la distinción entre ausencia de cronología y falta de ocasión.

El ZIP local `.tools/SoloQ-e79ca22-r3.zip` tiene SHA-256 `a33f7718f172d406d2be47e319b10a927d3a2b7e9f3c42b29ef737c35efab39b`. La interfaz, el servicio y el puente proceden de `e79ca22`. Reutiliza el host nativo verificado de `24c96a7` sin cambios de código nativo, las dependencias de r2 y el origen HTTPS del servicio de grupo extraído del instalador RC.6 verificado. El ejecutable encuentra la carpeta runtime y usa el modo instalado. El ZIP no incluye la clave de Riot. Se contrastaron 2.702 archivos y se probó la apertura del servicio extraído en dos ocasiones con SQLite temporal en Linux. Pendientes WebView2, el proveedor real, la autorización del equipo y la valoración del responsable.

## Tarjetas y referencias en r4

El responsable mostró una propuesta con evidencia cuantificada y confirmación pendiente. La tarjeta repetía el ejercicio y el motivo, mostraba un enlace interno en bruto y, en Inicio, el texto largo rebasaba el contenedor. Esto acredita la presentación de una propuesta. La activación y la aceptación siguen pendientes de evidencia.

Con dos objetivos sintéticos y una ventana de 1024 px, el documento llegó a medir 3634 px. El selector de Inicio incluía el ejercicio entero. Ahora usa el título, conserva el ejercicio para distinguir títulos iguales y deja el texto completo debajo. La prueba incluye un título sin espacios. También se recuperó la etiqueta de «Nuevo objetivo» y se ajustaron la acción de consejo y la cabecera de «Rango y LP» en ventanas estrechas.

En Linux x64 con Node 22.23.4, Playwright 1.64.1 y Chromium 156.0.8078.4 se exploraron 23 anchos entre 320 y 1920 px en Inicio, Plan, Evolución y Coach durante el ajuste. Las regresiones de `web/e2e/ux.spec.ts` y `web/e2e/coach-chat.spec.ts` en `c81acf1ccfe1b8e812583c18fa1814fa15dee4c2` comprueban 320, 390, 768, 1024 y 1440 px, la apertura de referencias y la ausencia de repeticiones. La revisión independiente detectó que un identificador de evento antiguo podía quedar visible en el ejercicio. Se recuperó su enlace y se verificó con una propuesta personal.

El ZIP privado `SoloQ-c81acf1-r4.zip` tiene SHA-256 `7be65461267f1aad0bc79db57181abdc9eacd423ccbabf1422855cce21131d61`. Conserva el host Windows x64 de `24c96a7` y la configuración del servicio de grupo de r3. Se comprobaron las 2702 entradas del manifiesto. En Linux se inició dos veces el servicio extraído con SQLite temporal y Node local. Tanto `/` como `/api/health` respondieron 200 en ambos arranques. Falta la comprobación en Windows con WebView2.

## Prueba parcial del responsable

El 20 de diciembre de 2026, tras la entrega de r4, el responsable confirmó cuatro de los cinco puntos propuestos. La versión de referencia es el ZIP de la sección anterior. Queda por confirmar la versión ejecutada y el entorno exacto.

| Punto | Resultado comunicado |
| --- | --- |
| 1. Inicio | Correcto. El ejercicio se lee dentro de la tarjeta y queda claro el siguiente paso. |
| 2. Plan de mejora | Correcto. El objetivo acordado y el acceso a su evidencia funcionan. |
| 3. Evolución | Correcto. Se puede seleccionar el objetivo e interpretar su seguimiento y revisión. |
| 4. Conversación nueva | Sin probar por falta de cuota del Coach. |
| 5. Persistencia | Correcto. El objetivo y las conversaciones se conservan tras cerrar y volver a abrir la aplicación. |

La prueba cubre la consulta del acuerdo y la persistencia tras reiniciar. Siguen pendientes el registro de práctica en una partida nueva, la revisión posterior y la respuesta real del Coach.

En Linux x64 con Node 22.23.4, las 309 pruebas web de `7a255a75fcbce3ea2f47acd78a7ee95a1ac52f33` pasaron con datos sintéticos. `web/tests/chat.test.ts` verificó que el contexto de otra conversación incluye el objetivo confirmado y su seguimiento. `web/tests/training-outcomes.test.ts` contrastó la lectura del Coach con la de la aplicación y sus fuentes locales. La calidad de la respuesta generada requiere el punto 4.

## Conversación nueva con el perfil sintético de r4

El responsable confirmó que consultó al Coach en una conversación nueva sin adjuntar el acuerdo ni la nota. La respuesta del proveedor real (GPT-6.3-Astra, esfuerzo bajo) recuperó el ejercicio y su criterio de éxito, el intento registrado y la reflexión. El responsable abrió la referencia y confirmó la partida de ADC `EUW1_9900001`. El Coach recomendó mantener el ejercicio, propuso una acción concreta y dejó abierta la causa de la falta de coordinación con una sola observación. El punto 4 queda comprobado para este perfil sintético. Se conserva el resumen sin transcribir el diálogo ni la nota.

En Linux x64 con Node 22.23.4 y `48a7bf8`, se contrastó el JSON sintético `SoloQ-Prueba-r4-ADC-MID.json` (SHA-256 `907dde75ce199e0a3a170ecb8b2460162a597e62a27cab7f08fa789f7e976d5f`, fuera de Git). Las funciones de selección y presentación coinciden con `c81acf1`. Al leer el JSON con `parseDocument`, `trainingPopulation` incluye solo la partida de ADC en el ejercicio. Para las dos victorias con Xayah del 19 de diciembre, `matchReferenceLabel` muestra 15:00 para ADC y 16:00 para la partida posterior de Mid `EUW1_9900002` en la zona Europe/Madrid.

## Evolución tras el registro en r4

El responsable confirmó las cuatro comprobaciones en el perfil sintético. Evolución mostró «Comunicación antes de pelear», contabilizó un intento en la partida de ADC `EUW1_9900001`, excluyó la partida posterior de Mid `EUW1_9900002` y permitió consultar la evidencia y la reflexión. El intento acredita que el jugador registró la práctica. El resultado del ejercicio sigue sin medirse.

## Aceptación funcional de r4 en Windows 11

El responsable da por válida la r4 y confirma que la actualización manual de partidas funciona con su cuenta real en Windows 11. La referencia es el [paquete r4](#tarjetas-y-referencias-en-r4) de `c81acf1`. La huella registrada corresponde al ZIP preparado. No se ha medido la huella de la copia ejecutada en el equipo.

El recorrido aceptado incluye Inicio, Plan, persistencia, registro de práctica, seguimiento en Evolución y revisión con el Coach. Para el registro y la revisión se usaron partidas importadas del perfil sintético y el proveedor real. La aceptación es individual y funcional. Quedan fuera de esta evidencia la eficacia del entrenamiento en partidas propias y su utilidad sostenida para otros jugadores.

## Regreso en Windows 11

El 21 de diciembre de 2026 el responsable comunicó la versión **159.0.4402.72** de WebView2 en SoloQ Lab. En la [prueba de regreso](../../2026-12-19-load-match-history-on-demand/verification.md) con actualización opcional, tras minimizar y volver a Mis partidas, el estado cambió a «Último lote confirmado el 21/12/2026, 13:14:13. Cobertura parcial».

El cambio de hora acredita una confirmación durante la prueba. En `c81acf1`, `web/lib/server/refresh.ts` también actualiza la marca cuando la consulta termina sin identificadores nuevos. En `web/components/soloq/matches.tsx` la cobertura sigue siendo parcial mientras no conste el fin del historial disponible ni el límite de Riot. Se acepta el regreso. No se deducen altas, historial completo, número de consultas ni aparición del aviso de reintento.

El responsable aplazó las pruebas de accesibilidad en WebView2. Al retomarlas, comprobar teclado, retorno del foco al cerrar la evidencia, lector de pantalla y zoom al 200 % en el recorrido crítico. La [prueba de Chromium](#comprobación-de-accesibilidad-en-chromium) conserva su alcance original.

## Dictamen individual de r4

Se acepta el ZIP r4 para uso personal del responsable en Windows 11. La experiencia de una persona con su cuenta y un perfil sintético acredita el recorrido descrito arriba. El arranque, la presentación del ejercicio y la consulta de evidencia se pudieron completar tras las correcciones. La práctica de ADC excluyó la partida de Mid por diseño. Se conserva el filtro de rol. La revisión del Coach recuperó la práctica en una conversación nueva.

Según la [matriz](../../../../../docs/audit/strategic-evidence.md), las [comparaciones técnicas](comparison.md) corresponden a sus muestras y revisiones. Se conservan las limitaciones de utilidad del Coach en casos sin cronología o con referencias desconocidas. No impidieron este recorrido. La [instalación y recuperación](windows.md) se ensayaron sobre otra compilación. Las diferencias entre compilaciones y la verificación de licencias y rendimiento del paquete concreto siguen siendo asuntos de distribución. Este dictamen no autoriza una publicación ni acredita accesibilidad en WebView2, mejora frente a RC.6 o eficacia sostenida con otros jugadores.

La revisión independiente de solo lectura contrastó la matriz en `4afcf25` y la lógica de confirmación en `c81acf1`. No encontró impedimentos para la aceptación individual con estos límites.
