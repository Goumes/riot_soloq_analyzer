# Prueba personal de Windows · 2.1

SoloQ Lab 2.0.0, host Tauri 0.1.0, commit `24c96a7628d415ee8cf7d8854ebd863b0ddbb995` de `develop`. [Compilación Windows 2025 x64](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50547591294). El candidato de [escritorio local](../../../../docs/desktop-local.md#abrir-la-build-comprobada-por-ci) conserva los perfiles en el almacén de candidatos. Antes de abrirlo sobre un perfil existente, exportar una copia v3 desde la versión anterior.

## Identidad y controles

El [job de escritorio](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50547591294/job/155969188705) pasó en Windows 10.0.26100.0 x64 con Node 22.24.0. Incluyó pruebas nativas, DPAPI, revisión de partida y descarga de respaldo en WebView2, reapertura y recuperación del almacén, puente del Coach, Riot simulado en el mismo perfil y revisión, exportación y vídeo con Worker aislado.

| Elemento | SHA-256 |
| --- | --- |
| [Artefacto original](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50547591294/artifacts/17333538241) con retención de 14 días | `6ba2a97e7b9f949281b3c6f49569c5ef43f5162ac29808fb63394aba791fe3d7` |
| `soloq-lab-desktop.exe` | `468c3a7d6ca9149e81639be1202620d1b592a21fdf645a79cbd00042e4384514` |
| ZIP de prueba local `.tools/SoloQ-Prueba-24c96a7.zip` | `226f9ce152852ef3103c85cfad2e577b57d39d0e44149905cbaa3eca9fe59219` |

Se contrastaron el resumen del artefacto con GitHub y los 27 archivos con el manifiesto. El ZIP de prueba agrega fuentes de ese commit, instrucciones y un lanzador local. Se comprobaron los 319 archivos enumerados en `huellas.json` tras extraer el ZIP. En Linux x64 con Node 22.23.4 y las dependencias web locales, el servicio extraído abrió dos veces un almacén SQLite temporal y devolvió HTTP 200 para Inicio y `/api/health` en ambos arranques. Falta ejecutar `Abrir.cmd` en el equipo de destino. Requiere WebView2, Node 22 x64 desde 22.20, Python 3.12 con `py` e Internet durante la preparación.

## Cobertura

Los ensayos de [sincronización 2.5](../../archive/2026-12-19-load-match-history-on-demand/verification.md) y [entrenamiento 3.4](../../archive/2026-12-19-personalize-training-loop/verification.md) cubren variantes sintéticas en los entornos y commits allí indicados. El [ensayo de instalación y recuperación](windows.md) pertenece a la versión anterior. La [matriz](../../../../docs/audit/strategic-evidence.md) mantiene separados los criterios de aceptación individual, distribución y utilidad sostenida.

### Comprobación de accesibilidad en Chromium

En Linux x64 y Node 22.23.4, Playwright ejecutó sobre la interfaz extraída del ZIP y el servidor de pruebas local tres casos de [ux.spec.ts](../../../../web/e2e/ux.spec.ts) con perfiles sintéticos y ventana inicial de 720 × 500 CSS px. Pasaron 3/3 con el filtro `el teclado queda|acuerdo personal en Inicio|Plan abre evidencia`. Se comprobaron teclado, retorno del foco, corrección y persistencia de la respuesta, cambio de perfil, revisión y apertura de evidencias.

Los primeros intentos usaban selectores de la vista amplia. Para reproducir la variante compacta, abrir «Abrir menú» con Enter antes de ir a Mis partidas, esperar «Respuesta guardada.» en el ejercicio y comprobar la etiqueta de la cuenta en la región «Tu perfil de jugador» al cerrarse el menú. Se adaptó una copia temporal de la prueba. El tamaño reducido solo comprueba la redistribución del contenido y las interacciones ensayadas.

## Para reanudar

- Registrar Windows, WebView2 y el paquete probado. Comprobar la actualización manual con Riot configurado y el regreso opcional tras minimizar al menos un minuto. Si solo se dispone de una copia importada, dejar sin acreditar la sincronización.
- Recoger en conversación el recorrido efectivo desde Inicio y partidas recientes hasta elegir una prioridad, contrastar un ejemplo, acordar un ejercicio, practicar, registrar la partida, consultar progreso y evidencia y volver al Coach para decidir. Omitir datos de perfil, claves y conversaciones privadas.
- Completar la revisión técnica en WebView2 con teclado, retorno del foco, lector de pantalla y zoom al 200 %. Ante un impedimento, registrar expectativa y resultado, vincular la corrección y repetir el paso afectado en la nueva versión.
- Dejar 2.1 abierta hasta contar con estas comprobaciones y la valoración del responsable. Contrastar entonces los hallazgos con la matriz en 3.1.
