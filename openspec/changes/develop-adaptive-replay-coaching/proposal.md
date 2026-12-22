# Proposal

## Why

El jugador quiere entender sus decisiones con un entrenador que recuerde qué ha aprendido y le ayude a decidir por sí mismo. Una jugada aislada y su resultado aportan poca evidencia sobre qué sabía, qué intentó hacer y qué podría repetir en la siguiente partida.

En el [ensayo de Windows](windows.md) el jugador encontró las mismas jugadas en dos listas, perdió un punto al quitarlo y tuvo que salir de la revisión para conectar el Coach. Los mensajes parecían publicaciones sueltas y los detalles técnicos ocultaban la pregunta que tocaba resolver. El rediseño acordado parte de una tarea sencilla. El jugador elige una jugada, conversa junto al vídeo y puede volver a la pregunta pendiente.

## What Changes

- Unificar Cronología, Revisión y notas y Vídeo en Revisión. Al entrar, mostrar las recomendaciones disponibles junto a la exploración por instante, con vídeo opcional.
- Compartir la conversación de Coach de IA con Revisión y Entrenamiento mediante un componente reutilizable que también permita consultas desde Inicio y Evolución. Conservar el formato, la respuesta progresiva, el borrador y la conexión al ampliar el chat o volver a la vista compacta.
- Reunir la guía y las consultas manuales en una lista única con la decisión que merece atención, el instante y el estado. Permitir deshacer, recuperar descartes y regenerar la selección conservando las conversaciones.
- Continuar el diálogo de cada jugada sin repetir premisas ni anticipar consecuencias. Resolver el contexto técnico internamente y explicar en lenguaje de juego las dudas que cambian el consejo.
- Preparar a petición del jugador una sesión guiada, permitir exploración libre o focalizada en un ejercicio y recuperar el hilo tras una interrupción.
- Revisar intención, información disponible, alternativas, ejecución y consecuencias. Reconocer aciertos y errores con independencia del resultado.
- Combinar explicación directa y preguntas según el contexto, el conocimiento demostrado y las preferencias del jugador.
- Mantener por perfil una historia corregible de competencias, ayudas y resultados. Proponer prácticas medibles y revisar si se transfieren a nuevas partidas.
- Ofrecer el recorrido completo por texto con instante manual. Evaluar por separado qué dudas justifican una captura opcional.

### Dependencies

Se apoya en [review-replays-with-coach](../review-replays-with-coach/tasks.md) 1.1–1.3 para puntos, conversaciones y antecedentes, y en [personalize-training-loop](../archive/2026-12-19-personalize-training-loop/tasks.md) para acuerdos y ejercicios. El [roadmap](../../../docs/rewrite-roadmap.md) conserva su orden. La investigación y la planificación no adelantan la ejecución. El control automático depende de 2.1–2.2 del primer cambio y las imágenes de 3.1–3.2. Ambas integraciones conservan sus condiciones de activación.

## Capabilities

### New Capabilities

### Modified Capabilities

- [player-workspace](../../specs/player-workspace/spec.md) reduce la ficha a Resumen y Revisión, organiza las notas desde una frase y reserva el vídeo aportado para opciones secundarias.
- [match-analysis](../../specs/match-analysis/spec.md) separa las fuentes anteriores a la decisión de sus consecuencias.
- [coach-workspace](../../specs/coach-workspace/spec.md) incorpora chat contextual reutilizable, dirección compartida, enseñanza adaptativa y seguimiento longitudinal.
- [private-data-persistence](../../specs/private-data-persistence/spec.md) conserva la sesión y la evolución de competencias de cada perfil.

## Impact

Afecta al dominio temporal, la selección de contexto, la revisión de jugadas, el plan existente y las copias privadas. Conserva la separación entre servidor, interfaz y puente. Sin nuevos permisos de Riot, asistencia en vivo, captura continua ni cambios automáticos del plan. El [estudio de fuentes](research.md) delimita qué se puede demostrar.
