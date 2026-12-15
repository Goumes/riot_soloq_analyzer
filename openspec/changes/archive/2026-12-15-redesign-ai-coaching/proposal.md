## Why

El coach puede guardar un plan a petición del jugador según sus instrucciones. El servidor comprueba el rol y la estructura del plan, y hay llamadas que pueden dejar un cambio parcial si el guardado falla. La calidad y el fundamento de las recomendaciones requieren criterios que se puedan evaluar con datos reproducibles.

## What Changes

- Usar un consentimiento verificable antes de modificar objetivos desde el chat, con aplicación idempotente y resultado consistente.
- Evaluar recomendaciones con casos reproducibles sobre cobertura, incertidumbre, hechos comprobables, atribución causal y pertinencia del ejercicio.

### Dependencies

- `implement-evidence-traceability` identifica el respaldo disponible para cada observación.
- `implement-statistical-validation` establece los límites para interpretar estimaciones con muestras incompletas.
- Reutilizar las pruebas locales de `harden-security` y coordinar cambios de callbacks con ese contrato. La habilitación de escrituras del Coach en el instalador depende de este cambio.

## Capabilities

### New Capabilities

### Modified Capabilities

- `coach-workspace` requiere autorización de las mutaciones y respuestas que respeten el alcance de las fuentes observadas.

## Impact

Afecta a herramientas del coach, servicio de planes, chat, backups y pruebas de contrato y calidad. [Auditoría del coach](../../../../docs/audit/experience-coaching.md).
