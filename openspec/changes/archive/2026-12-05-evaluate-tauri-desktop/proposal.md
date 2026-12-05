## Why

La aplicación actual se usa desde el navegador y recupera datos de Windows mediante respaldos. Antes de reintroducir una aplicación instalada, hay que comprobar si algún recorrido de revisión o integración local lo justifica y qué coste de seguridad y distribución tendría.

## What Changes

- Evaluar Tauri, Electron, Chromium, PWA y la web con el puente local con las mismas tareas definidas, fixtures sintéticos y una matriz reproducible.
- Registrar la decisión, condiciones de reevaluación, coste de mantenimiento e impacto en el respaldo portable en un ADR.

### Dependencies

- `harden-security` fija los límites de confianza y la protección de datos que debe conservar cualquier opción de escritorio. El ensayo alojado sigue siendo requisito para publicar esa modalidad.

## Capabilities

### New Capabilities

### Modified Capabilities

## Impact

Entrega una evaluación y un ADR. La evidencia de un prototipo local descartable se incorpora si hace falta medir los criterios. La decisión habilita el traslado incremental de la plataforma, con un cambio posterior para integrar la aplicación y verificar su distribución. [Arquitectura de la web privada](../../../../docs/architecture.md).
