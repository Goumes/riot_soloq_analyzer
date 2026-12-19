# Prueba personal de Windows · 2.1

SoloQ Lab 2.0.0, host Tauri 0.1.0, commit `24c96a7628d415ee8cf7d8854ebd863b0ddbb995` de `develop`. [Compilación Windows 2025 x64](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50547591294). El candidato de [escritorio local](../../../../docs/desktop-local.md#abrir-la-build-comprobada-por-ci) conserva los perfiles en el almacén de candidatos. Antes de abrirlo sobre un perfil existente, exportar una copia v3 desde la versión anterior.

## Identidad y controles

El [job de escritorio](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50547591294/job/155969188705) pasó en Windows 10.0.26100.0 x64 con Node 22.24.0. Incluyó pruebas nativas, DPAPI, revisión de partida y descarga de respaldo en WebView2, reapertura y recuperación del almacén, puente del Coach, Riot simulado en el mismo perfil y revisión, exportación y vídeo con Worker aislado.

| Elemento | SHA-256 |
| --- | --- |
| [Artefacto original](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50547591294/artifacts/17333538241) con retención de 14 días | `6ba2a97e7b9f949281b3c6f49569c5ef43f5162ac29808fb63394aba791fe3d7` |
| `soloq-lab-desktop.exe` | `468c3a7d6ca9149e81639be1202620d1b592a21fdf645a79cbd00042e4384514` |
| ZIP de prueba local `.tools/SoloQ-Prueba-24c96a7.zip` | `226f9ce152852ef3103c85cfad2e577b57d39d0e44149905cbaa3eca9fe59219` |

Se contrastaron el resumen del artefacto con GitHub y los 27 archivos con el manifiesto. El ZIP de prueba agrega fuentes de ese commit, instrucciones y un lanzador local. Se comprobaron los 319 archivos enumerados en `huellas.json` tras extraer el ZIP. En Linux x64 con Node 22.23.4 y las dependencias web locales, el servicio extraído abrió dos veces un almacén SQLite temporal y devolvió HTTP 200 para Inicio y `/api/health` en ambos arranques. La primera edición requería WebView2, Node 22 x64 desde 22.20, Python 3.12 con `py` e Internet durante la preparación.

## Cobertura

Los ensayos de [sincronización 2.5](../../archive/2026-12-19-load-match-history-on-demand/verification.md) y [entrenamiento 3.4](../../archive/2026-12-19-personalize-training-loop/verification.md) cubren variantes sintéticas en los entornos y commits allí indicados. El [ensayo de instalación y recuperación](windows.md) pertenece a la versión anterior. La [matriz](../../../../docs/audit/strategic-evidence.md) mantiene separados los criterios de aceptación individual, distribución y utilidad sostenida.

### Comprobación de accesibilidad en Chromium

En Linux x64 y Node 22.23.4, Playwright ejecutó sobre la interfaz extraída del ZIP y el servidor de pruebas local tres casos de [ux.spec.ts](../../../../web/e2e/ux.spec.ts) con perfiles sintéticos y ventana inicial de 720 × 500 CSS px. Pasaron 3/3 con el filtro `el teclado queda|acuerdo personal en Inicio|Plan abre evidencia`. Se comprobaron teclado, retorno del foco, corrección y persistencia de la respuesta, cambio de perfil, revisión y apertura de evidencias.

Los primeros intentos usaban selectores de la vista amplia. Para reproducir la variante compacta, abrir «Abrir menú» con Enter antes de ir a Mis partidas, esperar «Respuesta guardada.» en el ejercicio y comprobar la etiqueta de la cuenta en la región «Tu perfil de jugador» al cerrarse el menú. Se adaptó una copia temporal de la prueba. El tamaño reducido solo comprueba la redistribución del contenido y las interacciones ensayadas.

## Incidencia de arranque y revisión r2

El responsable intentó abrir la primera edición en Windows. Esperaba llegar a Inicio. El verificador encontró Node 20.11.1 y detuvo el lanzador antes de abrir el almacén. Queda bloqueada la aceptación de 2.1 hasta repetir el arranque y completar el recorrido.

La revisión local `.tools/SoloQ-24c96a7-r2.zip` tiene SHA-256 `dff96cafe8e1953221fb3bcbbfb284e6b616c02b3056704ca0e9b4e2736fa23b`. Mantiene la aplicación de `24c96a7`. El lanzador invoca explícitamente el Node incluido tanto para verificar como para abrir la aplicación. Conserva el Node del equipo y prescinde de instalaciones durante el arranque.

- Node 22.23.5 x64 procede del ZIP oficial verificado con [SHASUMS256](https://nodejs.org/dist/v22.23.5/SHASUMS256.txt). Python 3.12.10, sus dependencias y Codex 0.169.1 proceden del [instalador RC.6 verificado](comparison.md). Se excluyeron el puente anterior y su configuración. La revisión usa el puente del candidato.
- En Linux x64 se contrastaron los 2.953 archivos del ZIP, las rutas de los ejecutables y las importaciones del puente con Python 3.12. Con Node 22.23.4 el servicio extraído respondió HTTP 200 para Inicio y salud en dos arranques sobre un perfil temporal sin instalar dependencias. Sigue pendiente el arranque nativo de r2 en Windows con WebView2.

## Corrección del Coach · r3

El responsable pudo conversar con el Coach y pidió configurar un ejercicio. Recibió solo texto. Inicio y Evolución no mostraban el nuevo seguimiento. No se conserva contenido del perfil. El puente y la API bloqueaban también las propuestas pendientes. La sincronización de r2 utilizaba la credencial local del candidato y se comunicó un rechazo de Riot.

La revisión `e79ca224a4a643b58db32874020afaaa0e56c4f0` permite preparar objetivos y planes. La decisión exige el origen local, la sesión del WebView, un turno completado para activar, el perfil y la versión de la propuesta. Un turno interrumpido descarta sus borradores de entrenamiento. La revisión independiente señaló el riesgo de un rol incompatible, los borradores interrumpidos y la presentación y trazabilidad de las fuentes. Se corrigieron y se añadieron pruebas dirigidas.

La [lectura tras una baja](../../../../web/lib/domain/post-kill.ts) cuenta por partida y plazo las bajas propias verificables seguidas de muerte, las supervivencias y las exclusiones. Los [casos de prueba](../../../../web/tests/coach-context.test.ts) cubren límites de 10, 15 y 30 segundos, muertes compartidas, empates, ventanas truncadas y datos ausentes. El resultado es descriptivo. La [prueba de conversación](../../../../web/tests/chat.test.ts) recupera el ejercicio aceptado en otro hilo. Los acuerdos cualitativos se revisan con declaraciones. Los cuantitativos conservan su referencia y la cobertura de su medida.

En Linux x64 con Node 22.23.4 y Python 3.12.11 pasaron tipos, lint, 309 pruebas web, 62 del puente, calidad y OpenSpec. Tras compilar desde una extracción limpia, `node --experimental-transform-types experiments/desktop-riot/sync.mjs` comprobó con datos sintéticos la propuesta, el rechazo de la decisión desde el puente, el control de versión, la confirmación repetida, la interrupción y la reapertura.

En Chromium la primera pasada local agotó la espera de Inicio en el último escenario. La compilación limpia de `e79ca22` pasó los 42 escenarios con `npm run test:e2e`, incluidos el cambio de perfil durante el guardado y la distinción entre ausencia de cronología y falta de ocasión.

El ZIP local `.tools/SoloQ-e79ca22-r3.zip` tiene SHA-256 `a33f7718f172d406d2be47e319b10a927d3a2b7e9f3c42b29ef737c35efab39b`. La interfaz, el servicio y el puente proceden de `e79ca22`. Reutiliza el host nativo verificado de `24c96a7` sin cambios de código nativo, las dependencias de r2 y el origen HTTPS del servicio de grupo extraído del instalador RC.6 verificado. El ejecutable encuentra la carpeta runtime y usa el modo instalado. El ZIP no incluye la clave de Riot. Se contrastaron 2.702 archivos y se probó la apertura del servicio extraído en dos ocasiones con SQLite temporal en Linux. Pendientes WebView2, el proveedor real, la autorización del equipo y la valoración del responsable.

## Para reanudar

Extraer r3 en una carpeta nueva y abrir `soloq-lab-desktop.exe` con la versión anterior cerrada. Solicitar un ejercicio en una conversación nueva, comprobar la tarjeta pendiente, confirmar y revisar el mismo ejercicio en Inicio, Plan, Evolución y una segunda conversación.

- Registrar Windows, WebView2 y el paquete probado. Comprobar la actualización manual con Riot configurado y el regreso opcional tras minimizar al menos un minuto. Si solo se dispone de una copia importada, dejar sin acreditar la sincronización.
- Recoger en conversación el recorrido efectivo desde Inicio y partidas recientes hasta elegir una prioridad, contrastar un ejemplo, acordar un ejercicio, practicar, registrar la partida, consultar progreso y evidencia y volver al Coach para decidir. Omitir datos de perfil, claves y conversaciones privadas.
- Completar la revisión técnica en WebView2 con teclado, retorno del foco, lector de pantalla y zoom al 200 %. Ante un impedimento, registrar expectativa y resultado, vincular la corrección y repetir el paso afectado en la nueva versión.
- Dejar 2.1 abierta hasta contar con estas comprobaciones y la valoración del responsable. Contrastar entonces los hallazgos con la matriz en 3.1.
