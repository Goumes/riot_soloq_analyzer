# Contrato del dominio de análisis v3

Ámbito del contrato vigente entre Riot Match-V5, las copias v3 y la persistencia del perfil. Las reglas se aplican en los validadores y adaptadores enlazados. Las observaciones de rango mantienen un registro paralelo por cola y fecha.

## Identidades

| Dato | Alcance y procedencia |
| --- | --- |
| Propietario y perfil | En alojamiento, el propietario se deriva del emisor y sujeto verificados de Access. El perfil autorizado dentro de ese espacio posee sus partidas, relaciones de evidencia y observaciones. [Identidad](../../web/lib/server/identity.ts) · [Perfiles](../../web/lib/server/profiles.ts). |
| Cuenta Riot | `riot_id` es el nombre visible. La vinculación guardada usa `platform` y `puuid`, y el servidor deriva `regional_routing` de la plataforma. El cambio de PUUID requiere comprobar el participante de una partida histórica. El PUUID anterior se conserva como alias para reconocer copias compatibles. [Validador](../../web/lib/domain/importer.ts) · [Reasignación](../../web/lib/server/riot-identity.ts). |
| Partida y participante | Cada partida está identificada en su plataforma. En persistencia, `match_id` va asociado al perfil. La importación v3 y el listado de Riot comprueban prefijo de plataforma y sufijo decimal. El detalle de Riot comprueba también el identificador solicitado y que el PUUID de la cuenta identifica un único participante. `participant_id` es un entero de 1 a 10 en esa partida. [Importador](../../web/lib/domain/importer.ts) · [Cliente](../../web/lib/server/riot.ts) · [Normalizador](../../web/lib/domain/riot-normalizer.ts). |
| Evento e instantánea | El identificador de evento normalizado se deriva de la partida y un hash canónico del evento de Riot. El identificador de instantánea incluye la partida y el tiempo relativo original en milisegundos. La importación utiliza los identificadores guardados para resolver notas y relaciones de cronología. [Normalizador](../../web/lib/domain/riot-normalizer.ts) · [Repositorio](../../web/lib/server/repository.ts). |
| Observación de rango | Registro del perfil con fecha `observed_at` y estados por cola. Solo/Duo y Flex se mantienen por separado incluso si se muestrean en el mismo instante. [Modelo de rango](../../web/lib/domain/rank.ts) · [Repositorio](../../web/lib/server/repository.ts). |

## Unidades y disponibilidad

| Dato | Representación v3 | Conversión o disponibilidad |
| --- | --- | --- |
| Inicio de partida | `game_start_timestamp`, entero en milisegundos desde la época Unix | La importación acepta `game_creation` como respaldo si falta el campo de inicio. Se valida el rango de fechas de JavaScript. |
| Duración | `game_duration_seconds`, entero positivo en segundos | Match-V5 informa `gameDuration` en segundos. `game_duration_minutes` se deriva para presentación y tasas. |
| Cronología | `timestamp_seconds`, `offset_seconds` y ventanas en segundos | El normalizador divide los tiempos relativos de eventos y fotogramas de Riot entre 1.000. Los desplazamientos de referencia pueden ser negativos, por ejemplo, antes del objetivo de muestreo. |
| Disponibilidad del marcador y de la cronología | Cero numérico observado, `null` para cronología ausente y métricas de evidencia indisponibles | Una partida sin cronología puede conservar el marcador. Un conteo cero derivado exige datos suficientes y válidos. |
| Cola de partida | `queue_id` y `data_quality.queue_scope` | `420` identifica Solo/Duo, un identificador distinto se conserva como `other` para revisión y un dato omitido se representa como `legacy_unknown`. La elegibilidad histórica de la última categoría sigue las reglas vigentes de la muestra. |
| Fecha de rango | `observed_at` como fecha ISO de la observación | La fecha identifica cuándo se obtuvo el estado de rango, con separación por cola respecto de otros estados observados. |

La copia v3 admite `matches` como lista o historial con valores que envuelven cada partida en `data`. El importador conserva las relaciones válidas y aplica el alcance de cola al normalizar las partidas. Los próximos contratos que crucen lenguajes pueden derivar validación de estas implementaciones y sus escenarios de prueba. [Importador](../../web/lib/domain/importer.ts) · [Pruebas del contrato](../../web/tests/analysis-domain.test.ts) · [Pruebas de reasignación](../../web/tests/riot-identity.test.ts).

Cuando una importación o actualización conserva una cronología válida anterior junto a un marcador más reciente, `timeline_provenance` recoge la procedencia de la cronología si el registro previo la contiene. El campo es opcional en las copias v3. La procedencia de la normalización del marcador continúa en `normalization_provenance`. [Fusión de evidencia](../../web/lib/domain/importer.ts).

## Compatibilidad del almacén anterior

Las migraciones SQL son el historial autoritativo del esquema de D1. La actualización desde `0003` conserva el perfil existente bajo el propietario `local`, las observaciones de ambas colas y las claves de los objetos de partida y del coach. La prueba recupera los vínculos entre partida, evento, nota, mensaje e instantánea mediante un sustituto local del almacén de origen. [Migraciones](../../web/drizzle/) · [Prueba de actualización](../../web/tests/data-migration-contract.test.ts).

`0004` conserva los resúmenes y referencias en D1, crea `payload_parts` vacío y deja el contenido de los objetos en R2. El lector actual necesita los bloques de `payload_parts` para abrir el detalle. El procedimiento de traslado usa una copia v3 obtenida con acceso al almacén de origen. Se importa en una base D1 nueva o en un destino local que acredite la compatibilidad v3. La restauración en el instalador Windows forma parte de su aceptación. [Migración 0004](../../web/drizzle/0004_private_web.sql) · [Almacén actual](../../web/lib/server/resources.ts) · [Arquitectura](../architecture.md).

`0005` inicia la revisión de ingestión por perfil en cero. Los trabajos pendientes conservan el cursor y las partidas ya confirmadas. La actualización retoma el cursor guardado incluso si el trabajo es anterior a los contadores de cobertura por resultado. [Migración 0005](../../web/drizzle/0005_ingestion_revision.sql) · [Prueba de actualización](../../web/tests/data-migration-contract.test.ts).
