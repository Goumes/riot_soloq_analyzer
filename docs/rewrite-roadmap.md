# Roadmap de SoloQ Lab

La referencia de producto es [RC.6 para Windows x64](../openspec/changes/archive/2026-12-18-streamline-desktop-delivery/tasks.md#4-publicar-por-hitos), publicada en el canal privado desde `90cda8f`. La revisión de planes parte de `b766d85`. El [inventario](audit/openspec-inventory.md) conserva los hitos ya acreditados y la [matriz estratégica](audit/strategic-vision.md) distingue lo verificado de lo pendiente.

## Orden de trabajo vigente

**Empezar por [la tarea 1.1 del flujo de desarrollo](../openspec/changes/streamline-development-loop/tasks.md#1-medir-y-preparar)** para medir la preparación y la reanudación del desarrollo en un clon limpio y un worktree preparado. La prioridad 0 tiene precedencia sobre todo trabajo de producto, incluso si hay una espera externa. Durante esa espera se avanza en las demás tareas viables del mismo cambio.

| Prioridad | Cambio | Requisito de entrada | Resultado exigido |
|---|---|---|---|
| 0 | [streamline-development-loop](../openspec/changes/streamline-development-loop/tasks.md) | Base actualizada y evidencia de CI existente | Dos copias eligen la misma tarea. Preparación repetible, selección local y remota contrastada, controles de calidad y coste medido hasta la integración. |
| 1 | [stabilize-profile-core](../openspec/changes/stabilize-profile-core/tasks.md) | 0 integrado y archivado | Separar combinación de datos y publicación. Demostrar equivalencia de lecturas, aislamiento, rollback y reanudación en v3 y v4, incluso con escrituras concurrentes. |
| 2 | [redesign-frontend](../openspec/changes/redesign-frontend/tasks.md) | 1 integrado y verificado | Recorrer Evolución → partida → Plan y volver al indicador con sus filtros y foco. Probar teclado, lector, zoom 200 %, vídeo local y distinción entre cero y ausencia en WebView2. |
| 3 | [track-training-outcomes](../openspec/changes/track-training-outcomes/tasks.md) | 2 y una métrica vigente con umbral acordado | Verificar dos ventanas posteriores disjuntas, cobertura, citas y una decisión confirmada coherente entre Plan, Evolución y Coach. |
| 4 | [deepen-match-diagnostics](../openspec/changes/deepen-match-diagnostics/tasks.md) | 2 y una pregunta de revisión concreta | Validar una oportunidad con denominador, exclusiones y revisión independiente antes de ampliar indicadores o representación espacial. |
| 5 | [validate-strategic-outcomes](../openspec/changes/validate-strategic-outcomes/tasks.md) | Evidencia de 1–4 para el dictamen global | Registrar evidencia y regresiones por hito. Exigir observaciones longitudinales voluntarias para concluir utilidad sostenida. |
| Diferido | [harden-security](../openspec/changes/harden-security/tasks.md) | Autorización de la modalidad alojada y entorno aislado | Acreditar con dos identidades del proveedor el acceso, la separación y la recuperación. El backend privado de Riot tiene su propia evidencia. |

### Cómo seleccionar trabajo

1. Consultar la tabla por prioridad. Dentro del cambio, retomar primero la tarea autorizada en curso o pendiente de verificación. Consultar su propuesta, diseño, escenarios y evidencia antes de reutilizar resultados. Las fechas del listado de OpenSpec indican actividad.
2. Con 0 completado, iniciar el inventario de escrituras de 1. Fijar en ese cambio el protocolo de comparación antes de medir. Aplicarlo en cada hito. Los resultados se anotan junto al cambio que los produce. El dictamen los enlaza.
3. Ante una dependencia externa, registrar en la tarea qué la desbloquea. Tras agotar lo independiente, pasar solo a filas con entradas satisfechas. El seguimiento personal precede al diagnóstico porque puede usar el catálogo actual. El diagnóstico puede avanzar si falta acordar el umbral de entrenamiento.
4. Dar por terminada una tarea solo después de comprobar el merge de su PR en `develop`, actualizar la rama local por avance rápido y verificar el resultado en el SHA integrado. Aplicar este criterio también a tareas de documentación y planificación.
5. Al archivar un cambio completo, trasladar la evidencia al inventario, retirar la fila resuelta, actualizar las dependencias y verificar el siguiente punto de entrada en `develop`. Una PR parcial mantiene el cambio abierto.

## Referencia para la estabilización

- **Flujo.** Reutilizar [continuidad](../openspec/changes/archive/2026-12-05-define-ai-development-workflow/tasks.md), [validación selectiva](spec-driven-development.md#validación-y-coste) y los checks obligatorios `specs` y `soloq-ci`. El primer cambio mide y corrige el trabajo repetido sobre esa base.
- **Datos.** La instalación es autoridad de sus perfiles. [Tauri, WebView2, Node y SQLite](../openspec/changes/archive/2026-12-12-integrate-tauri-desktop/tasks.md) sostienen la consulta sin red. Conservar [procedencia](../openspec/changes/archive/2026-12-06-version-analysis-provenance/tasks.md), [restauración](../openspec/changes/archive/2026-12-12-restore-large-profile-histories/tasks.md), [autorización de Riot por equipo](../openspec/changes/archive/2026-12-18-centralize-riot-credentials/tasks.md) y [confirmación de cambios del Coach](../openspec/changes/archive/2026-12-15-redesign-ai-coaching/tasks.md).
- **Entrega.** La aceptación del instalador de prueba (antiguo 2d) y la publicación de RC.6 corresponden a ese hito. Cada nuevo paquete requiere revisión de instalación, actualización, recuperación, huella y presupuestos del [ADR 0003](adr/0003-escritorio-tauri.md). La excepción de interrupción de RC.6 se limita a ese paquete.

## Trabajo fuera de la cola

Los planes retirados se recuperan en [Git, revisión b766d85](https://github.com/Goumes/riot_soloq_analyzer/tree/b766d855a8efd4d0838bc7e8e7774e55c78b375a/openspec/changes). Al cumplirse la condición, volver a contrastar el alcance con las specs vigentes y proponer el incremento mínimo.

| Plan retirado | Condición de reactivación y evidencia necesaria |
|---|---|
| `migrate-analytics-engine` | Dos mediciones del mismo recorrido con mejora ≥20 % del p95 incluida la transferencia, paridad de resultados, recursos dentro de presupuesto y retorno a TypeScript. [ADR 0002](adr/0002-evaluar-nucleo-analitico-rust.md). |
| `implement-player-benchmarking` | Decisión de entrenamiento que necesite una cohorte externa y fuente autorizada. Pilotar una métrica con cola, rol, parche, campeón, región, banda oficial fechada, exclusiones, tamaños efectivos e incertidumbre por jugador o sesión. |
| `extend-ranked-history` | Necesidad de comparar periodos con calendario verificable por plataforma. Probar dos transiciones, 0 LP, huecos, remakes y colas separadas. Acreditar denominadores y rachas antes de cruzarlos con habilidades. |

La modalidad alojada de perfiles, móvil, PWA, VOD externos, sincronización entre equipos y automatización del cliente requieren alcance aprobado. Miniflare/D1 mantiene el prototipo y R2 solo sirve para recuperar objetos legados. Anomalías y predicción requieren una decisión de entrenamiento concreta y validación fuera de muestra.

## Referencias de producto

| Referencia | Criterio para SoloQ Lab |
|---|---|
| DPM.LOL | Conectar filtros, historial y LP. Una comparación debe explicar el recorte de cola, rol, parche o fase y permitir abrir sus partidas. [Data Studio](https://dpm.lol/studio/clear/platform?lane=bottom) · [Seguimiento de LP](https://dpm.lol/premium) |
| iTeroCoach | Vincular el análisis pospartida con una prioridad de entrenamiento y dejar el detalle accesible. [Macro Coach](https://www.itero.gg/) · [Simplificación de la interfaz](https://www.itero.gg/articles/app-update-v3-10) |
| Mobalytics | Facilitar la comparación consigo mismo y entre cohortes comparables, con unidades y muestra visibles. [Guía de GPI](https://mobalytics.gg/lol/guides/mobalytics-beginners-guide#h-gamer-performance-index-gpi) |
| League of Graphs | Mantener filtros de campeón, rol y rango fáciles de encontrar en vistas densas. [Estadísticas y filtros](https://www.leagueofgraphs.com/) |

El benchmarking de práctica usa cohortes explicables y respeta el rango oficial de Riot. La evaluación de escritorio requiere verificar qué datos permite usar Riot y en qué momento. [Políticas de League of Legends](https://developer.riotgames.com/docs/lol).
