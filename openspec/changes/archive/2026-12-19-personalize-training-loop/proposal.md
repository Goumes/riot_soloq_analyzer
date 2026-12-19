# Proposal

## Why

Hoy Inicio pide elegir un objetivo y el seguimiento avanzado presupone que el jugador quiere reducir sus muertes. El jugador necesita descubrir qué le conviene practicar, contrastar sus propias ideas y saber qué cambiar tras cada sesión, incluso cuando la habilidad requiere su testimonio.

## What Changes

- Abrir una conversación desde Inicio con una inquietud propia o con «No sé por dónde empezar». Contrastar hipótesis con partidas, contexto y preferencias antes de acordar una prioridad.
- Acordar un ejercicio, su situación de uso, cómo revisarlo y qué justificaría cambiarlo o cerrarlo. Permitir reglas compuestas con datos disponibles, preguntas cualitativas o ambas.
- Destacar en Inicio una acción para la siguiente partida según la prioridad acordada. Permitir cambiar de ejercicio sin cerrar los demás, registrar la práctica sin rellenar una reflexión completa y consultar el progreso partida a partida. Reservar estadísticas generales para consulta voluntaria.
- Entre partidas, recordar el ejercicio y ofrecer una pregunta opcional vinculada a él. El jugador puede pedir un consejo breve para la siguiente partida sin iniciar una revisión de sesión.
- Actualizar el progreso local al sincronizar. Ofrecer una revisión con el Coach a petición del jugador, con las partidas ya seleccionadas y el contexto del plan. Conservar el aprendizaje al ajustar el ejercicio o cambiar de prioridad.
- Durante esa revisión, señalar si reaparece un problema que el jugador dio por superado. Mostrar las jugadas que lo respaldan y proponer retomarlo si merece prioridad. Mantener el cierre y el plan hasta que el jugador decida.

### Dependencies

Usa las partidas guardadas y la cobertura de [`load-match-history-on-demand`](../2026-12-19-load-match-history-on-demand/tasks.md). Cuando falte historial, el Coach puede sugerir ampliarlo sin iniciar descargas. Reutiliza propuestas confirmadas de `redesign-ai-coaching`, navegación de `redesign-frontend`, procedencia de `version-analysis-provenance` y revisiones de `track-training-outcomes`, ya archivados. Entrega el recorrido a `validate-strategic-outcomes` para su aceptación individual en Windows. Los mapas y diagnósticos tácticos específicos quedan [fuera de la cola](../../../../docs/rewrite-roadmap.md#trabajo-fuera-de-la-cola).

## Capabilities

### New Capabilities

### Modified Capabilities

- [`coach-workspace`](../../../specs/coach-workspace/spec.md) guía el diagnóstico y la revisión de prioridades con el jugador.
- [`competitive-analytics`](../../../specs/competitive-analytics/spec.md) evalúa criterios personales reproducibles y distingue progreso de práctica.
- [`player-workspace`](../../../specs/player-workspace/spec.md) conecta Inicio, Plan, partidas, Evolución y Coach sin volver a introducir el contexto.
- [`private-data-persistence`](../../../specs/private-data-persistence/spec.md) preserva acuerdos, registros y revisiones históricos por perfil.

## Impact

Dominio TypeScript, validación de planes y herramientas del Coach, contratos de copias, servicio local y vistas compartidas. Se conserva la consulta manual y sin conexión. Quedan fuera las nuevas fuentes, el entrenamiento en tiempo real y los cambios de proveedor.
