# Proposal

## Why

En `b766d85`, el resumen muestra tres cambios por fecha de modificación, el contenedor prepara OpenSpec y deja el escáner para otro paso, y una propuesta que incluye `.openspec.yaml` cae en la batería general. Estas diferencias obligan a reconstruir prioridades y coste en cada sesión.

## What Changes

- Unificar la preparación y la reanudación desde un clon o worktree, con diagnóstico local de requisitos y acceso remoto opcional.
- Verificar que roadmap, cambios, enlaces y decisiones de aplazamiento concuerdan. Mostrar la siguiente tarea viable incluso tras un checkout que cambie las fechas.
- Compartir la selección de pruebas local y de CI. Incluir formato, dependencias y licencias según el alcance. Medir repeticiones, esperas y fallos en el ciclo completo hasta el archivo.

### Dependencies

`define-ai-development-workflow` y `streamline-desktop-delivery` ya aportan continuidad, selección de trabajos, checks obligatorios y auto-merge. Este cambio precede a `stabilize-profile-core` y a los incrementos de producto. [Orden vigente](../../../../docs/rewrite-roadmap.md#orden-de-trabajo-vigente).

## Capabilities

### New Capabilities

### Modified Capabilities

- [`spec-driven-development`](../../../specs/spec-driven-development/spec.md) concreta el diagnóstico de preparación, la selección reproducible de trabajo y la correspondencia entre validación local y remota.

## Impact

Guías de desarrollo, Dev Container, preparación local, resumen del proyecto, selector de CI y pruebas del repositorio. La publicación y las reglas de protección vigentes delimitan la verificación.
