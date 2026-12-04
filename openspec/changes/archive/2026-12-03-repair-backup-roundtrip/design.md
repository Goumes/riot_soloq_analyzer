## Context

El exportador reúne el perfil completo. El importador admite un máximo por archivo y el Worker acota el cuerpo HTTP. La auditoría reprodujo el desajuste con 1.001 partidas importadas en dos lotes.

## Goals

Entregar respaldos que se puedan restaurar, con límites explícitos y conservación de relaciones entre partidas, progreso y conversaciones.

## Decisions

- Conservar el formato v3 y distinguir el límite de las copias completas del límite de historiales. El botón de descarga conserva la serialización compacta que se mide en el servidor.
- Validar las copias generadas con el lector vigente y aplicar el presupuesto de tamaño y escrituras antes de devolver una descarga. El importador conserva las comprobaciones de identidad, referencias y límites, y publica el lote en una transacción.
- Restaurar el contexto completo al crear un perfil. En un perfil existente, incorporar elementos de las cuatro colecciones de coaching por identificador y conservar las versiones y preferencias del destino. Guardar el estado de revisión al restaurar sin incorporarlo a la huella de la evidencia.
- Probar en SQLite la ida y vuelta con más de 1.000 partidas, la importación repetida y un fallo del lote. Un lote D1 usa una transacción y una consulta por invocación. Las cuotas de CPU, almacenamiento y tiempo de ejecución del Worker siguen aplicando. [Límites de D1](https://developers.cloudflare.com/d1/platform/limits/#limits) · [Transacciones por lote](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch).

## Risks / Trade-offs

Los perfiles que superen la capacidad de un archivo reciben un error explícito y conservan sus datos. El formato segmentado requerirá definir la consistencia del snapshot y la recuperación.

El límite de 25 MiB acota el formato. Las pruebas locales no miden el uso de memoria y tiempo del Worker con una copia próxima a ese tamaño.

## Migration Plan

Desplegar exportación e importación juntas. Para una copia superior a 1.000 partidas se requiere esta versión del lector.
