# Proposal

## Why

El jugador quiere discutir una jugada mientras mira su repetición oficial y recuperar después lo aprendido en ese instante. El coste de la consulta debe estar bajo su control, incluso cuando decide prescindir por completo de imágenes.

## What Changes

- Preparar automáticamente Replay API al iniciar una revisión oficial en Windows y restituir el ajuste previo al terminar, incluso tras una interrupción.
- Durante los ensayos, ofrecer en el candidato Windows un diagnóstico voluntario de conexión local sin acceder a playback. Permitir comprobar la escucha local incluso antes de abrir una repetición y evitar conectar con un propietario ajeno. Evitar el reenvío automático del puerto de Replay API en el contenedor de desarrollo y distinguir la ausencia de escucha de un fallo de conexión TCP. Si SoloQ abrió la repetición, comprobar a petición del jugador si el modo, el proceso y la versión son coherentes con aquella apertura. Contrastar por separado y a petición del jugador los indicadores locales en una repetición y como espectador, sin consultar al juego.
- Permitir al jugador abrir la repetición desde la ficha de Windows con el cliente de League abierto. Comprobar la disponibilidad, solicitar la descarga a League cuando proceda y explicar si no se puede revisar. Distinguir la aceptación del lanzamiento de la indicación de reproducción del cliente. Mantener la apertura manual. Solo durante los ensayos, ofrecer un vínculo manual tras abrir desde SoloQ. Verificar cada petición y pedir al jugador confirmar la partida si falta su identificador. Explicar en la ficha qué comprobación impidió el vínculo sin revelar datos locales. Distinguir una escucha asignada a otro proceso de la falta de evidencia. Saltar a momentos sugeridos por el Coach o fijar un instante libre durante la reproducción.
- Durante los ensayos, comprobar a petición del jugador si el proceso vinculado tiene una única ventana visible y estable, sin leer imágenes ni autorizar capturas.
- Al terminar las pruebas de control, dejar la revisión lista para el uso diario antes de cerrar el cambio. Eliminar todos los botones y textos de prueba. Una sola acción para abrir la repetición local o descargarla y abrirla debe preparar Replay API en segundo plano, vincular automáticamente la sesión verificada y mostrar los controles útiles. Al cerrar el reproductor, liberar la sesión y restaurar el ajuste sin intervención del jugador.
- Permitir capturar la repetición desde SoloQ a pantalla completa, tanto si la cubre como si League estaba minimizado. Preservar el foco y recuperar la minimización tras la captura.
- Conversar junto a la repetición con texto y cronología por defecto. Permitir añadir a una pregunta una secuencia breve de capturas elegidas por el jugador.
- Guardar preguntas, respuestas y conclusiones por jugada, incluso cuando falte la grabación. En cada revisión solicitada recuperar automáticamente solo los antecedentes pertinentes del perfil, distinguir hipótesis de acuerdos confirmados y pedir aprobación antes de modificar el plan.

### Dependencies

Iniciar tras la aceptación individual de la base en [`validate-strategic-outcomes`](../archive/2026-12-21-validate-strategic-outcomes/tasks.md). Reutilizar los acuerdos y la revisión de ejercicios de [`personalize-training-loop`](../archive/2026-12-19-personalize-training-loop/tasks.md). Distinguir el cierre de una repetición de la actualización opcional al volver de [`load-match-history-on-demand`](../archive/2026-12-19-load-match-history-on-demand/tasks.md). Apoyarse en `implement-evidence-traceability` y `redesign-ai-coaching` para referencias y turnos.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`match-analysis`](../../specs/match-analysis/spec.md) vincula el reloj de la repetición oficial con puntos de revisión.
- [`coach-workspace`](../../specs/coach-workspace/spec.md) permite dialogar sobre cada jugada, recuperar sus conclusiones e identificar las capturas enviadas como fuente temporal.
- [`coach-bridge`](../../specs/coach-bridge/spec.md) limita los adjuntos al turno solicitado y hace visible el consumo disponible.
- [`private-data-persistence`](../../specs/private-data-persistence/spec.md) preserva la conversación por instante y excluye las capturas temporales.

## Impact

Host Windows, ficha de partida, chat, almacenamiento local, copias y puente Python. Se conservan el reproductor local y las notas existentes. Quedan fuera la observación continua, la asistencia durante partidas en curso, la descarga en segundo plano sin petición del jugador y el análisis de plataformas externas.
