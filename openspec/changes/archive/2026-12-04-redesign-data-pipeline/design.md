## Context

El Worker descubre candidatos, recupera detalles y cronologías, normaliza y guarda mediante trabajos acotados. La importación comprueba la existencia de un trabajo activo antes de su lote. Un contrato explícito permite verificar qué ocurre cuando ambas operaciones coinciden.

## Goals

Preservar procedencia, cobertura y evidencia válida. Hacer observables los resultados de reintentos, actualización e importación concurrentes.

## Decisions

- Diferenciar detalles guardados, ausentes y descartados, y contar la cobertura de cronologías aptas para calcular eventos. Una indisponibilidad temporal del detalle conserva el cursor y permite tres intentos consecutivos. Si solo falla la cronología, se conserva el marcador y el siguiente descubrimiento puede proponer su reparación. `Retry-After` mantiene la pausa compartida y conserva el cursor.
- Usar una revisión compartida por perfil. El lote D1 comprueba propietario y revisión antes de publicar una importación o actualización. Para cada resultado de actualización también comprueba que la concesión siga vigente. Si la comprobación falla, D1 revierte el lote. Cada publicación admite hasta tres intentos que vuelven a leer la evidencia cuando cambia la revisión. Se conservan las cronologías válidas y los eventos referenciados. Si se recupera una cronología anterior, se conserva su procedencia disponible en `timeline_provenance`.
- Confirmar cada resultado, sus bloques de evidencia y su cursor en el mismo lote D1. La última escritura confirma también la fecha de actualización y la cobertura. Si el descubrimiento termina sin partidas pendientes, su cobertura se publica bajo la misma revisión. El rango conserva su almacenamiento por observaciones y se consulta por separado.
- Los cambios de identidad, contexto, catálogos y preferencias que se leen durante la preparación incrementan la revisión. Las escrituras de notas con un evento comprueban su existencia bajo la misma revisión. El estado de revisión de la partida se conserva al actualizar el marcador.

## Risks / Trade-offs

Una secuencia de escrituras puede agotar los reintentos de publicación. Conservar el progreso confirmado y exponer un resultado recuperable para que el usuario retome el trabajo diferido.

## Migration Plan

La migración 0005 inicia las revisiones en cero. Los trabajos anteriores conservan identificadores, concesiones y cursores. Los recuentos de cobertura por resultado son opcionales para que un trabajo creado antes de la migración pueda continuar con sus datos originales.
