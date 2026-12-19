# Roadmap de SoloQ Lab

La referencia de producto es [RC.6 para Windows x64](../openspec/changes/archive/2026-12-18-streamline-desktop-delivery/tasks.md#4-publicar-por-hitos), publicada en el canal privado desde `90cda8f`. La revisión de planes parte de `b766d85`. El [inventario](audit/openspec-inventory.md) conserva los hitos ya acreditados y la [matriz estratégica](audit/strategic-vision.md) distingue lo verificado de lo pendiente.

## Orden de trabajo vigente

La primera prioridad activa tiene precedencia durante la integración. El resumen local lee la tabla y los bloqueos registrados en cada cambio.

La [revisión de las 16 especificaciones](audit/openspec-inventory.md#revisión-del-backlog-por-especificación) asigna cada requisito al trabajo que lo modifica o lo protege. La sincronización entrega las partidas confirmadas y su cobertura. El entrenamiento consume ese resultado, calcula el progreso y prepara la revisión. La aceptación individual reutiliza las pruebas de ambos cambios. La revisión de repeticiones añade conversaciones por instante al mismo plan.

| Prioridad | Cambio | Requisito de entrada | Resultado exigido | Tras |
|---|---|---|---| --- |
| 1 | [load-match-history-on-demand](../openspec/changes/load-match-history-on-demand/tasks.md) | Perfil vinculado o historial sintético de prueba | Cargar hasta 50 al vincular y hasta 10 novedades al abrir. Ofrecer actualización opcional al volver y actualización manual. Ampliar el historial solo a petición. | — |
| 2 | [personalize-training-loop](../openspec/changes/personalize-training-loop/tasks.md) | Acuerdo de personalización con el responsable | Descubrir una prioridad, acordar cómo practicarla y revisar el progreso por partida hasta ajustar o cerrar, con evidencia cuantitativa o cualitativa. | 1.3←1:2.2 |
| 3 | [validate-strategic-outcomes](../openspec/changes/validate-strategic-outcomes/tasks.md) | Candidato personalizado para Windows | Probar el recorrido con el responsable y resolver la aceptación individual con sus comentarios y los controles técnicos del paquete. | 2 |
| 4 | [review-replays-with-coach](../openspec/changes/review-replays-with-coach/tasks.md) | Recorrido personal aceptado en Windows | Revisar la repetición oficial con el Coach por texto, con capturas opcionales por pregunta. Recuperar cada jugada y lo aprendido desde la partida o el ejercicio. | 3 |

### Cómo seleccionar trabajo

1. Consultar la tabla por prioridad. Dentro del cambio, retomar primero la tarea autorizada en curso o pendiente de verificación. Consultar su propuesta, diseño, escenarios y evidencia antes de reutilizar resultados. Las fechas del listado de OpenSpec indican actividad.
2. Aplicar en cada hito el [protocolo de comparación](../openspec/changes/archive/2026-12-18-stabilize-profile-core/tasks.md#referencia-y-protocolo) y reutilizar la muestra sintética de dos perfiles. Los resultados se anotan junto al cambio que los produce. El dictamen los enlaza.
3. Ante una dependencia externa, registrar en la tarea qué la desbloquea. Tras agotar lo independiente, pasar solo a filas con entradas satisfechas.
4. Dar por terminada una tarea solo después de comprobar el merge de su PR en `develop`, actualizar la rama local por avance rápido y verificar el resultado en el SHA integrado. Aplicar este criterio también a tareas de documentación y planificación.
5. Al archivar un cambio completo, trasladar la evidencia al inventario, retirar la fila resuelta, actualizar las dependencias y verificar el siguiente punto de entrada en `develop`. Una PR parcial mantiene el cambio abierto.

## Referencia para la estabilización

- **Flujo.** Reutilizar [continuidad](../openspec/changes/archive/2026-12-05-define-ai-development-workflow/tasks.md), [validación selectiva](spec-driven-development.md#validación-y-coste) y los checks obligatorios `specs` y `soloq-ci`. Consultar la [medición del ciclo](../openspec/changes/archive/2026-12-18-streamline-development-loop/evidence.md).
- **Datos.** La instalación es autoridad de sus perfiles. [Tauri, WebView2, Node y SQLite](../openspec/changes/archive/2026-12-12-integrate-tauri-desktop/tasks.md) sostienen la consulta sin red. Conservar [procedencia](../openspec/changes/archive/2026-12-06-version-analysis-provenance/tasks.md), [restauración](../openspec/changes/archive/2026-12-12-restore-large-profile-histories/tasks.md), [autorización de Riot por equipo](../openspec/changes/archive/2026-12-18-centralize-riot-credentials/tasks.md) y [confirmación de cambios del Coach](../openspec/changes/archive/2026-12-15-redesign-ai-coaching/tasks.md).
- **Entrega.** La aceptación del instalador de prueba (antiguo 2d) y la publicación de RC.6 corresponden a ese hito. Cada nuevo paquete requiere revisión de instalación, actualización, recuperación, huella y presupuestos del [ADR 0003](adr/0003-escritorio-tauri.md). La excepción de interrupción de RC.6 se limita a ese paquete.

## Trabajo fuera de la cola

**Perfiles alojados.** Reactivar la antigua 2.1 de [seguridad](../openspec/changes/archive/2026-12-19-harden-security/tasks.md) únicamente si se decide ofrecer perfiles alojados. Antes de habilitarlos, abrir un cambio para verificar acceso, invitación, aislamiento y recuperación con dos identidades sintéticas de un proveedor autorizado en un Worker y una D1 de prueba aislados. Conservar evidencia anonimizada. Distribuir Windows o autorizar instalaciones para sincronizar con Riot no activa este ensayo.

**Pruebas con otros jugadores.** Cuando el responsable decida compartir una versión por el canal privado existente, recoger sus comentarios por versión y recorrido. Contrastar problemas repetidos con los requisitos antes de abrir nuevas tareas. Para evaluar utilidad sostenida se necesitan observaciones voluntarias de varias sesiones, selección, cobertura, abandono e incertidumbre. Esta evaluación se retira de la cola individual sin darla por realizada.

Los planes retirados se recuperan en [Git, revisión b766d85](https://github.com/Goumes/riot_soloq_analyzer/tree/b766d855a8efd4d0838bc7e8e7774e55c78b375a/openspec/changes) o en la revisión indicada en la fila. Al cumplirse la condición, volver a contrastar el alcance con las specs vigentes y proponer el incremento mínimo.

| Plan retirado | Condición de reactivación y evidencia necesaria |
|---|---|
| [`deepen-match-diagnostics`](https://github.com/Goumes/riot_soloq_analyzer/tree/487414f409ef7d5694e8f882bcb339cbca67f869/openspec/changes/deepen-match-diagnostics) | Retomar solo la parte que resuelva una pregunta de entrenamiento que las reglas personales y la cronología no cubran. Una interpretación táctica requiere denominador, exclusiones y validación independiente sobre casos anotados. Un mapa requiere una decisión que dependa de la ubicación, cobertura de coordenadas y alternativa tabular accesible. |
| `migrate-analytics-engine` | Dos mediciones del mismo recorrido con mejora ≥20 % del p95 incluida la transferencia, paridad de resultados, recursos dentro de presupuesto y retorno a TypeScript. [ADR 0002](adr/0002-evaluar-nucleo-analitico-rust.md). |
| `implement-player-benchmarking` | Decisión de entrenamiento que necesite una cohorte externa y fuente autorizada. Pilotar una métrica con cola, rol, parche, campeón, región, banda oficial fechada, exclusiones, tamaños efectivos e incertidumbre por jugador o sesión. |
| `extend-ranked-history` | Necesidad de comparar periodos con calendario verificable por plataforma. Probar dos transiciones, 0 LP, huecos, remakes y colas separadas. Acreditar denominadores y rachas antes de cruzarlos con habilidades. |

La modalidad alojada de perfiles, móvil, PWA, integración con plataformas externas de vídeo, sincronización entre equipos y automatización del cliente requieren alcance aprobado. Miniflare/D1 mantiene el prototipo y R2 solo sirve para recuperar objetos legados. Anomalías y predicción requieren una decisión de entrenamiento concreta y validación fuera de muestra.

## Referencias de producto

| Referencia | Criterio para SoloQ Lab |
|---|---|
| DPM.LOL | Conectar filtros, historial y LP. Una comparación debe explicar el recorte de cola, rol, parche o fase y permitir abrir sus partidas. [Data Studio](https://dpm.lol/studio/clear/platform?lane=bottom) · [Seguimiento de LP](https://dpm.lol/premium) |
| iTeroCoach | Vincular el análisis pospartida con una prioridad de entrenamiento y dejar el detalle accesible. [Macro Coach](https://www.itero.gg/) · [Simplificación de la interfaz](https://www.itero.gg/articles/app-update-v3-10) |
| Mobalytics | Facilitar la comparación consigo mismo y entre cohortes comparables, con unidades y muestra visibles. [Guía de GPI](https://mobalytics.gg/lol/guides/mobalytics-beginners-guide#h-gamer-performance-index-gpi) |
| League of Graphs | Mantener filtros de campeón, rol y rango fáciles de encontrar en vistas densas. [Estadísticas y filtros](https://www.leagueofgraphs.com/) |

El benchmarking de práctica usa cohortes explicables y respeta el rango oficial de Riot. La evaluación de escritorio requiere verificar qué datos permite usar Riot y en qué momento. [Políticas de League of Legends](https://developer.riotgames.com/docs/lol).
