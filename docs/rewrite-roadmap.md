# Roadmap de SoloQ Lab

La primera entrega es una aplicación privada Windows x64 para uso personal y, una vez acreditada la autorización de proveedores y la descarga restringida, para un grupo privado. El [inventario OpenSpec](audit/openspec-inventory.md) vincula cada capacidad y cada cambio con su evidencia. La [matriz estratégica](audit/strategic-vision.md) evalúa el alcance logrado frente a la visión.

## Orden de trabajo vigente

Al continuar, retoma la primera tarea autorizada en ejecución o pendiente de verificar si sigue siendo viable. Si hay una pausa, un aplazamiento o una dependencia externa, toma la primera tarea viable del orden siguiente. Consulta las tareas del cambio y su SHA o estado local antes de reutilizar evidencia. La numeración ordena las entregas. La última columna indica qué se puede preparar sin adelantar la aceptación.

| Orden | Incremento y responsable del contrato | Criterio de aceptación | Paralelismo viable |
|---|---|---|---|
| 1 · Completado | [Procedimiento con IA](../openspec/changes/archive/2026-12-05-define-ai-development-workflow/tasks.md). Guía y continuidad. | Dos sesiones nuevas identificaron la tarea viable, recuperaron el cierre y verificaron qué evidencia seguía vigente. | Diagnóstico de Actions y recopilación de evidencia ya disponible. |
| 2a · Completado | [Revisión sintética en Windows](../openspec/changes/archive/2026-12-12-integrate-tauri-desktop/tasks.md#1-aplicación-y-flujo-local). Host y servicio. | Build optimizada en Windows x64. Abrir en WebView2, revisar con vídeo local y exportar el perfil sintético y cerrar la ventana y auxiliares. Dos perfiles con IDs coincidentes, origen ajeno y operaciones nativas no autorizadas cubiertos por revisión independiente. Reutilizar [seguridad local](../openspec/changes/harden-security/tasks.md). | Autorizar el modo de uso de Riot y preparar fixtures del puente sin compartir credenciales ni modificar el host. |
| 2b · Completado | [Perfil local recuperable](../openspec/changes/archive/2026-12-12-integrate-tauri-desktop/tasks.md#1-aplicación-y-flujo-local). Runtime, almacén y copia base. | Comparar en el mismo Windows Miniflare con D1 persistente y servicio local con SQLite. Registrar decisión, arranque, CPU y RAM del árbol. En el runtime elegido, cerrar y reabrir sin red, restaurar v3 con relaciones equivalentes y superar una escritura o migración interrumpida. | Preparar el esquema de credenciales y los fixtures de copias grandes y procedencia. La implementación sobre el almacén espera a la decisión. |
| 2c · Completado | [Riot y Coach local](../openspec/changes/archive/2026-12-12-integrate-tauri-desktop/tasks.md#1-aplicación-y-flujo-local). Proveedores del candidato. | Sincronizar rango, partidas y cronologías con credencial autorizada. Probar reanudación ante límite o corte sin duplicados. Completar un turno real con cuenta personal de ChatGPT y evidencia local. Probar interrupción y desconexión con proveedor sintético. Cero credenciales en interfaz, copias, registros o instalador. | Riot y Coach admiten preparación y pruebas independientes con procesos y fixtures separados. Coordinar cambios del host con su responsable. |
| 2d · Aceptado por el responsable | [Instalador privado de prueba](../openspec/changes/streamline-desktop-delivery/tasks.md#4-publicar-por-hitos). Aceptación del candidato. | El responsable aceptó 2d a partir de sus pruebas personales previas y del ensayo sintético del instalador. Para acreditar una entrega se mide el paquete en su Windows de destino, se registra SHA-256, equipo, firma y recuperación tras actualizar. Los presupuestos de arranque, navegación y recursos quedan en el [ADR 0003](adr/0003-escritorio-tauri.md). | Activar la validación nativa selectiva en CI y preparar la procedencia de la entrega. |
| 3 · Bloqueante para entregar al grupo | [CI y distribución](../openspec/changes/streamline-desktop-delivery/tasks.md). Operación del repositorio y canal privado. | Recuperar Actions en `develop`. Acreditar en PR omisión válida, fallo, cancelación y avance de base, y exigir `soloq-ci` y `specs` en los dos rulesets. El mismo instalador verificado se entrega por tag autorizado con versión, changelog, procedencia y huella. Probar que una identidad sin acceso no descarga y que un reintento conserva los bytes. Validar el arranque en Windows de destino con la política de firma aplicable y acreditar el esquema de credencial de Riot autorizado para el grupo. | Actions y reglas generales pueden avanzar desde 1 con acceso. La puerta Windows espera a 2d y el instalador definitivo del grupo espera al backend de Riot. |
| 3 · Prerrequisito de entrega al grupo | [Credencial de Riot en el backend](../openspec/changes/centralize-riot-credentials/tasks.md). Acceso por invitación y sincronización. | El grupo sincroniza sin claves de Riot en sus instalaciones. El backend custodia la clave fuera de Git y el instalador. Acreditar el esquema autorizado, la rotación y la denegación de acceso ajeno. | Avanzar con datos sintéticos mientras se acredita el destino y el esquema autorizado. |
| 4 · Completado | [Confirmación del Coach](../openspec/changes/archive/2026-12-15-redesign-ai-coaching/tasks.md). Mutaciones de entrenamiento. | Confirmación vinculada al perfil y la versión. Rechazo, reintento, carreras y cambio de perfil verificados en SQLite y Chromium. Cinco turnos reales del candidato con cero errores críticos de procedencia, cobertura o causalidad. | La [aceptación de la entrega Windows](../openspec/changes/streamline-desktop-delivery/tasks.md#4-publicar-por-hitos) se acredita sobre el instalador. |
| 5 · Incremento de producto | [Evolución → partida → Plan](../openspec/changes/redesign-frontend/tasks.md). Presentación compartida. | Abrir evidencia con teclado, volver al indicador con sus filtros y foco, distinguir cero y ausencia y comprobar alternativa textual, zoom 200 % y vídeo local en Windows. | En paralelo con 4 y con el diseño de 6, usando valores del catálogo existente. |
| 6 · Completado | [Procedencia](../openspec/changes/archive/2026-12-06-version-analysis-provenance/tasks.md). Metadatos de resultados derivados. | Una métrica de marcador y otra de cronología. La misma entrada reutiliza resultados. Corregir una cronología invalida solo sus derivados, conserva los valores del turno anterior y produce contadores agregados sin identificadores. | Acordar los campos portátiles con 7 antes de editar el esquema de intercambio. |
| 7 · Completado | [Historiales grandes](../openspec/changes/archive/2026-12-12-restore-large-profile-histories/tasks.md). Formato y restauración. | SQLite local restauró 1.501 partidas con huella equivalente, reanudó una transferencia interrumpida y rechazó copias alteradas o de otra cuenta. Se conservaron v3 y sus límites. [Medición Windows](../openspec/changes/archive/2026-12-12-restore-large-profile-histories/evidence/v4-roundtrip.md). | La entrega privada continúa bajo las puertas del candidato Windows. |
| 8 · Incremento de producto | [Diagnóstico pospartida](../openspec/changes/deepen-match-diagnostics/tasks.md). Indicadores y evidencia. | Primero, una regla de oportunidad y conversión verificable en dos ventanas, con casos solapados, ausentes y anotaciones independientes. Después, recuento y distribución espacial con igualdad entre tabla y mapa y cobertura explícita. | Implementar el cálculo con fixtures fuera de las vistas de 5. Integrar tras acordar unidad y evidencia. |
| 9 · Incremento de producto | [Seguimiento de entrenamiento](../openspec/changes/track-training-outcomes/tasks.md). Protocolo longitudinal. | Una métrica estable, umbral práctico acordado, línea base y al menos dos ventanas posteriores disjuntas. Mismos valores y citas en Plan, Evolución y Coach. Probar insuficiencia, dependencia por sesión y decisión confirmada de mantener, ajustar o cerrar. | Elegir una métrica vigente tras 4 y acordar su versión con 6. Si se usa una métrica de 8, esperar a su aceptación. |
| 10 · Opcional para el primer canal privado | [Trayectoria de rango](../openspec/changes/extend-ranked-history/tasks.md). Temporadas y periodos. | Dos transiciones de temporada, origen importado, 0 LP y huecos verificables. Winrate y rachas reproducibles con denominador, cola y exclusiones explícitos. | Puede avanzar con 6–9 tras fijar plataforma y filtros. Comparar habilidades solo si 9 aporta periodos comunes. |
| 11 · Opcional y condicionado | [Comparación competitiva](../openspec/changes/implement-player-benchmarking/tasks.md). Cohortes. | Una métrica compartida en UI y Coach, con cobertura, recorte reproducible y n de jugadores y partidas. Publicación exige fuente autorizada, banda oficial fechada e incertidumbre por jugador o sesión. | Piloto sintético tras fijar el contrato estadístico y la interfaz de evidencia. |
| 12 · Evaluación por hito y cierre estratégico | [Validación estratégica](../openspec/changes/validate-strategic-outcomes/tasks.md). Dictamen independiente. | Por SHA y entorno, verificar los criterios del hito, tres tareas de jugador con éxito/tiempo/errores, teclado, lector y zoom 200 %, integridad de copia, instalación y actualización. Registrar dos builds limpias, licencias y regresiones. Para afirmar mejora sostenida, acreditar seguimiento voluntario con cobertura, abandono e incertidumbre. | Congelar fixtures, referencia, umbrales y guiones desde 2. El cierre global depende de la evidencia exigida por la visión. |

La entrega privada al grupo depende de la aceptación del instalador en 2d. Las capacidades posteriores se habilitan cuando superan su puerta correspondiente. El piloto de rango y la evaluación de contenedores ya aportaron evidencia para seleccionar Tauri. Sus resultados y el feedback cualitativo de Windows se conservan en el [archivo de evaluación](../openspec/changes/archive/2026-12-05-evaluate-tauri-desktop/tasks.md).

La aceptación personal de 2c quedó registrada en el [archivo de integración](../openspec/changes/archive/2026-12-12-integrate-tauri-desktop/tasks.md#evidencia-y-continuidad). La aceptación de 2d por el responsable habilita la comprobación nativa de 3.2. La [evidencia de entrega](../openspec/changes/streamline-desktop-delivery/tasks.md#4-publicar-por-hitos) sigue en 4.1 y 4.2.

## Grafo de dependencias

Las flechas sólidas indican una puerta de aceptación. Las discontinuas indican evidencia reutilizable, coordinación de contratos o dependencias que se activan al elegir una función.

```mermaid
flowchart TD
    PIL["Piloto de rango y selección de Tauri (archivo)"] --> WIN["2a · Revisión sintética Windows"]
    IA["1 · Continuidad con IA"] --> WIN
    SEC["Seguridad local · harden-security 1.1–1.2"] -.-> WIN
    WIN --> DATA["2b · Runtime y perfil recuperable"]
    DATA --> RIOT["2c · Riot"]
    DATA --> COACH["2c · Coach de consulta"]
    RIOT --> PKG["2d · Instalador de prueba"]
    COACH --> PKG
    CI["3 · Preparación de Actions y rulesets"] --> REL["3 · Entrega privada"]
    PKG --> REL
    RBE["3 · Backend privado de Riot"] --> REL
    PKG --> UX["5 · Revisión accesible"]
    PKG --> MUT["4 · Escrituras con confirmación"]
    DATA --> PROV["6 · Procedencia"]
    DATA --> BACK["7 · Copias grandes"]
    PROV -. "contrato portátil" .-> BACK
    UX -.-> DIAG["8 · Diagnóstico personal"]
    MUT --> TRAIN["9 · Seguimiento"]
    PROV -.-> TRAIN
    DIAG -. "si usa un indicador nuevo" .-> TRAIN
    DATA --> RANK["10 · Temporadas y rachas"]
    UX -.-> BENCH["11 · Cohortes autorizadas"]
    REL --> EVAL["12 · Dictamen por hito"]
    TRAIN -. "para probar mejora sostenida" .-> EVAL
```

Las dependencias archivadas por capacidad y la disposición de los cambios activos figuran en el [inventario](audit/openspec-inventory.md). El diagnóstico del acceso alojado, el benchmarking público y la adopción de Rust no bloquean la entrega privada Windows.

## Etapa desktop-first y trabajo diferido

- **Cloudflare, web, móvil y PWA.** Se conserva la implementación Worker/D1 y el ensayo offline de la PWA como referencia. Retomar producto alojado o móvil tras aprobación de alcance, identidad, custodia, recuperación y costes. El ensayo real de `harden-security` 2.1 pertenece a esa etapa. D1 emulado localmente es una alternativa de runtime. R2 solo interviene al recuperar cargas históricas de su almacén de origen. [Arquitectura](architecture.md).
- **Rust analítico.** `migrate-analytics-engine` queda diferido. Reabrir una frontera concreta ante dos mediciones representativas con mejora ≥20 % del p95 incluyendo proyección y transferencia, paridad y presupuestos de memoria, CPU, arranque y concurrencia. Rust sirve al host nativo de Tauri. [ADR 0002](adr/0002-evaluar-nucleo-analitico-rust.md).
- **Otros proveedores y automatización.** Sesiones detectadas automáticamente, integración adicional con el cliente, trabajo en segundo plano, VOD externos, herramientas de terceros y sincronización entre equipos requieren alcance aprobado y evidencia propia. Si el régimen autorizado de Riot exige custodia remota, acotar esa decisión a su credencial antes de compartir el paquete.
- **Escala e inferencia.** Para el dictamen medir 100, 1.000, 10.000 y 100.000 partidas sintéticas cuando corresponda. Si se supera un límite del producto, verificar el rechazo y medir la fase aislada. Separar métodos y entornos. Diferir anomalías, predicción y ampliación de cohortes hasta contar con una decisión de entrenamiento concreta y validación fuera de muestra.

## Referencias de producto


| Referencia | Criterio para SoloQ Lab |
|---|---|
| DPM.LOL | Conectar filtros, historial y LP. Una comparación debe explicar el recorte de cola, rol, parche o fase y permitir abrir sus partidas. [Data Studio](https://dpm.lol/studio/clear/platform?lane=bottom) · [Seguimiento de LP](https://dpm.lol/premium) |
| iTeroCoach | Vincular el análisis pospartida con una prioridad de entrenamiento y dejar el detalle accesible. [Macro Coach](https://www.itero.gg/) · [Simplificación de la interfaz](https://www.itero.gg/articles/app-update-v3-10) |
| Mobalytics | Facilitar la comparación consigo mismo y entre cohortes comparables, con unidades y muestra visibles. [Guía de GPI](https://mobalytics.gg/lol/guides/mobalytics-beginners-guide#h-gamer-performance-index-gpi) |
| League of Graphs | Mantener filtros de campeón, rol y rango fáciles de encontrar en vistas densas. [Estadísticas y filtros](https://www.leagueofgraphs.com/) |

El benchmarking de práctica usa cohortes explicables y respeta el rango oficial de Riot. La evaluación de escritorio requiere verificar qué datos permite usar Riot y en qué momento. [Políticas de League of Legends](https://developer.riotgames.com/docs/lol).
