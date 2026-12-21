# Proposal

## Why

La guía de SoloQ Lab ajusta el esfuerzo según el riesgo, pero una sesión fija no aplica esos cambios automáticamente. Queremos completar más tareas verificadas por unidad de cuota y comprobar si cambiar de modelo compensa las posibles pérdidas de caché y el retrabajo.

## What Changes

- Auditar la política y contrastar el protocolo instalado con la documentación oficial. Comparar primero selección fija, esfuerzo variable y cambio de modelo con tareas sintéticas equivalentes.
- Condicionar el desarrollo del selector a la continuidad, la calidad y el beneficio medido. Mantener el modo convencional disponible en todo momento.
- Ofrecer una entrada local opcional que use la suscripción de ChatGPT, un hilo y un turno cada vez. Decidir por fase, complejidad, bloqueos y cuota mediante reglas locales, sin clasificadores remotos ni subagentes.
- Explicar cada decisión y separar los valores solicitados de los confirmados. Medir consumo y resultados sin guardar conversaciones.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- [spec-driven-development](../../specs/spec-driven-development/spec.md) incorpora la selección local opcional y sus condiciones de adopción al procedimiento de ajuste del esfuerzo.

## Impact

Afecta a las herramientas Node de desarrollo, sus pruebas, la [guía de selección](../../../docs/codex-models.md) y el [roadmap](../../../docs/rewrite-roadmap.md). Sin dependencia funcional de otros cambios. Se planifica después de la prioridad activa `review-replays-with-coach`, sin bloquearla. El flujo de producto, el Coach, Tauri y los datos de jugadores quedan fuera.
