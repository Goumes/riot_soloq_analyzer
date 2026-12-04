# Design

## Context

La normalización guarda la muestra y su desfase en `checkpoint_deltas`, y proyecta el dato numérico en `metrics`. Evolución ya lee el indicador con el catálogo de entrenamiento. El resumen de cohortes usa la proyección numérica para calcular media, cuartiles y tamaño de muestra. [Propuesta](proposal.md)

## Goals / Non-Goals

**Goals**

- Reutilizar la definición de oro, CS y experiencia a 10 y 14 minutos al agregar partidas nuevas y resúmenes guardados.

**Non-Goals**

- Los puntos de tiempo destinados a explorar la cronología del detalle y la representación de la evidencia de origen corresponden a `openspec/specs/match-analysis/spec.md`.

## Decisions

- En `cohortStats`, resolver las claves registradas de punto temporal mediante `trainingMetric` y `metricValue`. Los consumidores actuales ya comparten ese agregado por medio de `scopedComparison`. El catálogo conserva la unidad, la comprobación de cronología y el margen aplicado por Evolución.
- Aplicar la decisión al leer. El cálculo usa la evidencia disponible en los resúmenes históricos. Una migración de la proyección guardada añadiría operaciones de persistencia y un requisito de despliegue. Cambiar la tolerancia de la cronología afectaría la inspección de la fuente en el detalle.
- La prueba de regresión combina la fixture sintética de Match-V5 con variantes de límite que verifican la cobertura y la presencia de datos. El contrato de salida mantiene las claves y usa los valores existentes para resultados ausentes, `n = 0` y estadísticas `null`.

## Risks / Trade-offs

- La corrección puede reducir la muestra y dejar diferencias ausentes en partidas históricas. Los consumidores reciben el tamaño observado y valores ausentes en el formato habitual.
- La comparación de Evolución ya usa el catálogo. Las pruebas deben comprobar la coincidencia del valor individual y la elegibilidad de ambos consumidores, además de conservar el criterio de tamaño de bloque propio de Evolución.

## Migration Plan

El cambio se aplica al releer los resúmenes con la nueva versión. El esquema y el formato de respaldo permiten volver a la versión anterior con los mismos datos.
