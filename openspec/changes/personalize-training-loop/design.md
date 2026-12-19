# Design

## Context

En `487414f`, `training-outcomes.ts` valida únicamente supervivencia v1. `training-metrics.ts`, `training-review.ts` y `coach-context.ts` reconocen temas por palabras. `evolution.ts` selecciona indicadores de reserva por rol y `overview.tsx` destaca las últimas diez partidas. Existen ejercicios, notas, evidencia fechada y confirmaciones atómicas que conviene reutilizar.

## Goals / Non-Goals

Una misma definición por objetivo alimenta Plan, Evolución y Coach. El jugador puede empezar sin datos, sin diagnóstico o sin fórmula. La primera entrega cubre observaciones del historial, eventos normalizados y declaraciones. No incorpora un editor de código, una biblioteca de diagnósticos por campeón ni otra pantalla de estadísticas.

## Decisions

1. **Acuerdo por perfil.** Extender el objetivo con prioridad explícita, motivo, contexto de práctica, ejercicio, criterio de éxito, próxima revisión y condiciones para ajustar o cerrar. Versionar por fecha efectiva y conservar la referencia al acuerdo anterior. Una prioridad puede tener sucesivos ejercicios. El rol y campeón acotan la muestra cuando proceda. Una etiqueta o una palabra del chat nunca elige una métrica. Los límites de tamaño de las solicitudes son técnicos y no fijan cuántos objetivos debe tener un jugador.
2. **Una conversación continua.** Inicio prepara un turno con el perfil activo, la selección editable de partidas aún sin revisar, el acuerdo y su última revisión. Si no hay acuerdo, ofrece partir de la inquietud del jugador o pedir orientación. Explicitar las partidas incluidas y la cobertura, incluso si hay que acotar la selección. Al sincronizar, actualizar la lectura local y preparar la selección sin enviar un turno. Mostrar en Inicio qué se va a revisar y permitir cambiar la selección antes de solicitar la revisión con una acción. Separar la petición del borrador de chat y conservar su texto y adjuntos. Reutilizar el identificador de solicitud en reintentos y recuperar el turno si ya existe. Si falta conexión, mantener la selección y esperar una nueva acción explícita. Reutilizar propuestas confirmadas y rechazar versiones obsoletas sin cambiar el plan.
3. **Reglas declarativas acotadas.** El Coach consulta qué indicadores, eventos, unidades y operaciones están disponibles y propone una definición que el servidor valida y explica. El dominio TypeScript resuelve referencias autorizadas, filtros, comparaciones con constantes compatibles, conteos, medias y proporciones. Para vínculos temporales admitir un evento de referencia y la existencia de otro en un intervalo relativo en segundos con extremos explícitos. Contar una vez cada referencia por ID de evento y partida. Probar, por ejemplo, el intervalo [−60, 0) antes de una captura. Los ejemplos de las specs son pruebas, nunca configuraciones iniciales. Excluir expresiones ejecutables y consultas arbitrarias.
4. **Observación y evaluación.** Fijar población, referencia, sentido o rango, umbral y revisión antes de evaluar. Una meta cualitativa puede tener solo una pregunta y evidencia enlazada. Desglosar por partida valor, procedencia, versión, elegibilidad y motivo de ausencia. Separar registro, ejecución declarada y resultado. Conservar los mínimos de comparación de `competitive-analytics` y restringir la inferencia a los métodos de `statistical-validation`. Una observación aislada permite revisar un ejercicio sin afirmar una mejora sostenida. Si cambia un dato, marcar lecturas previas como históricas y recalcular la vigente.
5. **Registro en contexto.** Reutilizar las anotaciones. Clave de la respuesta vigente por perfil, versión de ejercicio y partida. Ofrecer tres respuestas directas y permitir omitir o corregir. Separar la declaración de las notas libres y conservar estas últimas. Si hay varias prioridades, identificar el ejercicio en cada control. Hacer accesibles la confirmación y el reintento sin mover el foco.
6. **Revisión compartida.** La revisión explica variación, ejecución y dudas. Ajustar crea una versión a partir de la confirmación. Mantener conserva el criterio. Cerrar registra la evidencia disponible y la razón, distinguiendo logro de abandono. El jugador puede volver a la revisión desde su historial. Las escrituras se validan por perfil, versión e identificador de solicitud.

## Risks / Trade-offs

- Una regla parece medir una intención → mostrar la definición y sus límites antes de activar y permitir una pregunta complementaria.
- Una personalización genera ruido → priorizar la siguiente acción y dejar la exploración general a petición. Probar dos perfiles con el mismo historial y prioridades distintas.
- Un contexto excesivo por turno → enviar resultados y referencias pertinentes, reutilizar la procedencia y medir en el recorrido existente solo si cambia su coste.

## Migration Plan

Mantener el lector y las reglas de supervivencia v1 para series existentes. Guardar acuerdos nuevos con versión distinguible en el contexto. Activar escrituras después de validar lectura y restauración en los formatos de copia compatibles. Conservar notas antiguas negativas como negativas sin inferir ocasión. Probar rechazo atómico de versiones futuras. Ante una regresión, suspender las nuevas escrituras, conservar copia íntegra y usar un lector compatible antes de volver a escribir. Nunca degradar silenciosamente un acuerdo.
