## Context

El servidor ya conserva un contexto por turno y reconstruye referencias usando el repositorio del perfil. Las herramientas pueden recuperar evidencia adicional durante la respuesta. Los enlaces guardados en conversaciones anteriores se resuelven con el lector vigente.

## Decisions

- Extender el contrato de contexto con un conjunto versionado de fuentes servido durante el turno. Las entradas incluyen identificador, tipo de fuente, ámbito, unidad cuando proceda y el contexto de la observación. La denominación y rangos de métricas se obtienen del registro de métricas existente.
- Validar las referencias estructuradas contra ese conjunto y el perfil activo antes de vincularlas a una observación. Presentar procedencia y cobertura con el visor de contexto. Mostrar juntos la versión usada y el estado de vigencia cuando haya datos corregidos.
- Mantener una lectura compatible para conversaciones anteriores. Una referencia textual de un turno anterior conserva el recorrido de consulta y se muestra con el grado de procedencia disponible para ese formato.
- En las instantáneas de contexto v3, cada fuente incluye la ruta al dato enviado y un identificador acotado a la instantánea. El modelo recibe un catálogo breve. El servidor conserva la proyección histórica para la inspección y revalida las citas antes de publicar o restaurar la respuesta.
- La migración 0006 incorpora las referencias a los lotes de fuentes que añadieron las herramientas. Los lectores recuperan los lotes bajo el perfil autorizado. Una copia v3 reúne los lotes con la instantánea para restaurar el respaldo del turno junto con la conversación.
- El visor distingue valor cero, valor ausente y tamaño de muestra. Cuando se conoce la versión de la partida, el visor la compara con la publicada y mantiene disponibles los datos que vio el turno.

## Risks / Trade-offs

El registro debe permanecer acotado y respaldar solo los campos enviados efectivamente al coach. La resolución de una cita permite inspeccionarla y deja la comprobación de si justifica una interpretación al rediseño y la evaluación del coach.
