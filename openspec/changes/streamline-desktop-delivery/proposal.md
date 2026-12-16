# Proposal

## Why

SoloQ Lab ya dispone de scripts locales, pruebas sintéticas y cachés de CI. Terminar de integrarlos y reservar el empaquetado para hitos de escritorio reduce las esperas, la cuota de Codex y las compilaciones repetidas.

## What Changes

- Recuperar CI en `develop` tras el fallo de arranque de `470fb3a`. Alinear los rulesets activos de `develop` y `master` con los checks estables `soloq-ci` y `specs` tras acreditar el candidato en GitHub. Conservar la verificación por push hasta demostrar que la PR valida el resultado de integrar con la base vigente.
- Mantener ramas de funcionalidad, `develop`, `release/*` y `master`, con promoción por PR, auto-merge nativo y revisión proporcional al riesgo.
- Compartir comandos entre el Dev Container, Windows nativo y CI. Aplicar pruebas según la superficie afectada y acotar la espera, las cachés y los artefactos.
- Automatizar la entrega privada de hitos Windows x64 por tag autorizado. Entregar el instalador verificado, su huella y su procedencia en un destino con acceso restringido. Conservar las versiones estables y las referencias recuperables. Evaluar la caducidad de resultados temporales y candidatos experimentales por separado.
- Fijar presupuestos de apertura del producto instalado según la evidencia Windows y verificarlos sobre los bytes del hito.
- Usar runners estándar alojados por GitHub y herramientas gratuitas. La limpieza de ramas queda a cargo de GitHub.

## Dependencies

- [`evaluate-tauri-desktop`](../archive/2026-12-05-evaluate-tauri-desktop/tasks.md) aporta el ADR y la evidencia Windows del piloto.
- El [procedimiento de continuidad](../archive/2026-12-05-define-ai-development-workflow/tasks.md) y [`integrate-tauri-desktop`](../archive/2026-12-12-integrate-tauri-desktop/tasks.md) preceden a la puesta en servicio de la entrega privada. La auditoría de Actions, la preparación general de CI y la verificación de sus rulesets pueden avanzar con los comandos actuales, independientemente de la build nativa. La validación Windows obligatoria reutiliza el runtime del candidato. La entrega espera al instalador aceptado según el [roadmap](../../../docs/rewrite-roadmap.md#orden-de-trabajo-vigente).

## Capabilities

### New Capabilities

### Modified Capabilities

- [`spec-driven-development`](../../specs/spec-driven-development/spec.md) incorpora requisitos operativos de validación, integración y automatización de la entrega por hitos.

## Impact

Afecta a GitHub Settings y Actions, los scripts existentes, las entradas de desarrollo y verificación y el canal de entrega privada. La ejecución del candidato se describe en [`desktop-execution`](../../specs/desktop-execution/spec.md).
