## Why

La aplicación presenta resultados, notas y lecturas del coach en distintas vistas. Al pasar del indicador a su evidencia conviene mantener el alcance y distinguir los datos faltantes de un valor observado. La cobertura de accesibilidad actual se concentra en algunos recorridos de teclado y móvil.

## What Changes

- Revisar de forma incremental los recorridos de Evolución, detalle de partida y Plan. Empezar por el indicador de Evolución y su evidencia.
- Añadir comprobaciones de accesibilidad y de visualización consistente para los recorridos modificados.

### Dependencies

- Tras `stabilize-profile-core`, usar su muestra de dos perfiles para verificar selección y retorno. `define-domain-model` normaliza conceptos y disponibilidad. `reconcile-analytic-eligibility` alinea la lectura compartida. `integrate-tauri-desktop` aporta WebView2 para la aceptación del recorrido. La implementación sobre componentes y fixtures compartidos puede prepararse en Chromium.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`player-workspace`](../../../specs/player-workspace/spec.md) añade una consulta comprensible de evidencias y señales visuales en los recorridos de revisión.

## Impact

Afecta a componentes React, estilos y pruebas de navegador del flujo de revisión. [Auditoría de la experiencia web](../../../../docs/audit/experience-coaching.md).
