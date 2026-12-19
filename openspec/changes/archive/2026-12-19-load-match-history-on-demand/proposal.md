# Proposal

## Why

Una cuenta con cientos de partidas puede iniciar trabajos que continúan al reabrir el programa. El jugador necesita ver enseguida el historial local, encontrar sus partidas recientes y decidir cuándo merece la pena recuperar datos anteriores.

## What Changes

- Traer hasta 50 partidas de Solo/Dúo al vincular una cuenta nueva con Riot. Mantener la importación de copias disponible sin conexión.
- Al abrir la aplicación, mostrar el perfil local y comprobar en segundo plano si hay partidas posteriores. Descargar hasta 10 nuevas y ofrecer continuar si quedan más. Nunca iniciar una consulta al Coach.
- Ofrecer una comprobación opcional por perfil al volver a SoloQ Lab tras una ausencia. Confirmar las novedades en Riot y mantener la actualización manual disponible sin observar el juego.
- Separar la actualización de novedades de la búsqueda hacia atrás. Por acción manual, consultar un lote de hasta 50 y aprovechar las partidas ya guardadas. Mostrar antigüedad, huecos, límites y reintentos.
- Impedir que trabajos heredados, reparaciones o renovaciones de permisos conviertan una consulta reciente en una descarga de todo el historial.

### Dependencies

Reutilizar el arbitraje de `redesign-data-pipeline`, el aislamiento de `stabilize-profile-core` y la autorización de `centralize-riot-credentials`. El estado de cobertura alimenta [`personalize-training-loop`](../../personalize-training-loop/tasks.md) y su prueba en [`validate-strategic-outcomes`](../../validate-strategic-outcomes/tasks.md).

## Capabilities

### New Capabilities

### Modified Capabilities

- [`riot-data-ingestion`](../../../specs/riot-data-ingestion/spec.md) limita descubrimiento, descargas y recuperación por origen de la petición.
- [`player-workspace`](../../../specs/player-workspace/spec.md) diferencia historial local, novedades y ampliación voluntaria.

## Impact

Alta de perfiles, foco y visibilidad de la ventana propia, arranque de escritorio, historial, servicio de sincronización, trabajos persistidos y pruebas con Riot simulado. Se conservan las copias, cuotas, autorizaciones y contratos de identidad. Sin sondeo periódico, nueva infraestructura ni cambios en el canal de distribución.
