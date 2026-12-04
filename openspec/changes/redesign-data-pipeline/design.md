## Context

El Worker descubre candidatos, recupera detalles y cronologías, normaliza y guarda mediante trabajos acotados. La importación comprueba la existencia de un trabajo activo antes de su lote. Un contrato explícito permite verificar qué ocurre cuando ambas operaciones coinciden.

## Goals

Preservar procedencia, cobertura y evidencia válida. Hacer observables los resultados de reintentos, actualización e importación concurrentes.

## Decisions

- Delimitar adquisición, validación y normalización en funciones con entradas y salidas definidas por los contratos. Registrar alcance y procedencia por dato, y diferenciar resultados ausentes, diferidos y descartados.
- Usar una revisión compartida por perfil para confirmar la publicación de importación y actualización. Leer y normalizar fuera del lote, comparar la revisión al publicar y condicionar las escrituras a esa comparación. Volver a leer la evidencia y reintentar de manera acotada si el perfil cambió.
- Asegurar la persistencia del progreso y de los datos resultantes dentro del mismo límite de consistencia. Cubrir reintentos tras caducidad de concesión, `Retry-After`, Riot no disponible y respuesta inválida.

## Risks / Trade-offs

Una secuencia de escrituras puede agotar los reintentos de publicación. Conservar el progreso confirmado y exponer un resultado recuperable para que el usuario retome el trabajo diferido.

## Migration Plan

Iniciar la revisión del perfil con un valor compatible para los datos existentes. Verificar los trabajos pendientes procedentes de la versión anterior y conservar su progreso confirmado durante la actualización.
