# Auditoría inicial de SoloQ Lab

La [matriz estratégica](strategic-vision.md) contrasta estos hallazgos históricos con las correcciones posteriores. El [inventario OpenSpec](openspec-inventory.md) reúne los contratos, cambios y evidencias del corte actual.

La revisión se hizo sobre la rama `develop`, con el commit `8ef2634` y la transición a web privada presente en el árbol de trabajo. Los deltas cerrados posteriormente se consultan en el archivo de OpenSpec.

| Dominio | Evidencia y límites |
|---|---|
| Cuentas, Riot, ingesta, persistencia, aislamiento y rendimiento de datos | [Plataforma de datos](data-platform.md) |
| Métricas, análisis temporal y espacial, evolución, rango y comparación | [Analítica](analytics.md) |
| UI, visualización, accesibilidad, escritorio, coach, objetivos y puente local | [Experiencia y coaching](experience-coaching.md) |

La entrada web vive en `web/worker/` y sirve React y la API. TypeScript concentra la analítica en `web/lib/domain/`. Drizzle describe la persistencia D1 y `web/drizzle/` conserva las migraciones. `coach_bridge/` se ejecuta por separado en loopback. La [arquitectura](../architecture.md) describe sus límites de confianza.

## Prioridades históricas de la auditoría inicial

El [roadmap vigente](../rewrite-roadmap.md#orden-de-trabajo-vigente) y el [inventario OpenSpec](openspec-inventory.md#cambios-activos) recogen las decisiones posteriores y la prioridad de desarrollo.

1. Alinear la elegibilidad de métricas temporales entre Evolución y el Coach. La misma partida puede aportar una muestra a un consumidor y quedar fuera del otro.
2. Recuperar la garantía de restauración para perfiles que superen el límite de una sola importación. Auditar luego la concurrencia de importaciones y sincronizaciones para fijar el modelo de escritura.
3. Definir identidad, unidades y ausencia de evidencia antes de introducir contratos neutrales, benchmarking de jugadores, inferencia o un segundo motor. Medir carga y paridad antes de decidir una frontera en Rust.
4. Verificar el acceso alojado, la privacidad y la trazabilidad de recomendaciones con comprobaciones distintas de la integración local. La factibilidad de escritorio depende de esos límites.

Consulta la [secuencia de cambios](../rewrite-roadmap.md) para dependencias y trabajo paralelo.

La [línea base del motor TypeScript](analytics-benchmark.md) registra las primeras mediciones posteriores a la auditoría.
