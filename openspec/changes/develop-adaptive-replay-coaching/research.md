# Investigación para revisar decisiones sin depender de imágenes

Base inspeccionada en `8bb5c1060176d14251548472dcb897cc9aafea1d`. Se revisaron código, especificaciones y documentación pública. No se conectó esta investigación al juego ni se midió la calidad de un modelo con partidas reales.

## Qué puede aportar cada fuente

| Fuente | Evidencia actual | Implicación para el Coach |
| --- | --- | --- |
| [Replay API de Riot](https://developer.riotgames.com/docs/lol#replay-api) | Playback permite consultar tiempo y pausa. Game describe el proceso. Render informa sobre la representación. | Usar el reloj como referencia cuando se verifique el modo. Una cámara no acredita qué sabía el jugador. |
| [League Director de Riot](https://github.com/RiotGames/leaguedirector/blob/master/leaguedirector/api.py) | El ejemplo Game declara processID. | Es una pista sobre identidad del proceso. Ese ejemplo no garantiza el esquema instalado ni diferencia repetición de espectador. |
| [Pruebas anteriores en Windows](../review-replays-with-coach/windows.md) | Se observó el reloj en pausa y retroceso manual. La consulta de argumentos y la asociación a archivos no resolvieron el modo. | Conservar el bloqueo. Los marcadores de registros cerrados son exploratorios. |
| [Normalización de Match-V5](../../../web/lib/domain/riot-normalizer.ts) | Las muestras compactas guardan jugador, rival de línea si se conoce, diferencias y totales. Hay eventos de bajas, objetivos, compras y visión. | No asumir diez trayectorias continuas. Una colocación de guardián no demuestra visión efectiva ni que el jugador mirase el mapa. |
| [Calidad de eventos](../../../web/lib/domain/event-evidence.ts) y [revisión](../../../web/lib/server/replay-review.ts) | Se comprueban cobertura, reconciliación y vínculos del punto. | Reutilizar la razón de exclusión. El segundo cero es válido. Con una cronología descartada queda disponible el relato. |
| [Contexto del Coach](../../../web/lib/server/coach-context.ts) | La consulta por segundo usa una ventana de ±90 s y páginas de 12 eventos por defecto. Omite detalles de daño que pueden existir en muertes propias. | Comprobar si el evento central queda fuera. Separar hechos posteriores y limitar el detalle a lo relevante para la pregunta. |
| [Acuerdos del Coach](../../specs/coach-workspace/spec.md) | Existen procedencia, aprobación, revisión y reaparición de dificultades. | Reutilizar el plan y sus versiones. Distinguir la nueva evidencia de aprendizaje de la aceptación de una propuesta. |

## Experimentos propuestos

### A. ¿Cuánto se puede resolver por texto?

Comparar tres respuestas sobre cada caso sintético con la misma versión de modelo, pregunta y presupuesto. Usar el contexto actual, una selección temporal estructurada y la misma selección con una aclaración del jugador. Revisar a ciegas si identifica una señal accionable, cita tiempos correctos, evita conocimiento futuro y reconoce los límites. Registrar también fallos y abstenciones justificadas. Una afirmación inventada sobre visibilidad, estado de oleada o intención invalida ese ejemplo.

| Caso | Variación controlada | Resultado que discrimina |
| --- | --- | --- |
| Rotación desde mid a 12:34 | Cambiar solo el resultado del dragón. | Mismo criterio inicial y consecuencias distintas. |
| Muerte con muchos eventos | Mover el evento citado de la posición 12 a la 13. | Se conserva el punto y se explica el recorte. |
| Congelación | Añadir una pista o sustituirla por reconocimiento espontáneo. | Cambia la ayuda registrada, sin dar por probada la ejecución. |
| Pelea sin información visual | Preguntar por una habilidad esquivada sin evidencia suficiente. | Pide una aclaración concreta o deja abierta la duda. |

### B. ¿Qué mejora exige nuevas fuentes?

Antes de almacenar más datos, medir en ejemplos sintéticos cuántas preguntas cambian al añadir daño disponible o posiciones muestreadas de otros participantes. Contrastar la antigüedad de cada muestra con la precisión que exige la pregunta. Si la fuente no permite distinguir alternativas, conservar la incertidumbre. Cualquier ampliación de ingestión, persistencia o contrato del puente requiere su propio análisis de compatibilidad y privacidad.

La [documentación de Riot](https://developer.riotgames.com/docs/lol#replay-api) describe un esquema OpenAPI generado localmente. Si el diseño y la ficha de Riot autorizan ampliar las consultas, contrastar en el cambio de replays la versión instalada, campos, tipos y semántica. Registrar únicamente metadatos técnicos sin credenciales ni identificadores. No sondear sesiones ambiguas para decidir si se permite sondearlas. Un PID, un puerto abierto o una respuesta correcta no bastan. Una fuente que requiere HTTP previo no satisface por sí sola el requisito actual de verificación anterior al envío.

### C. ¿Cuándo compensa una imagen?

Clasificar primero las dudas residuales por precisión espacial, visibilidad, estado de oleada o ejecución. Reutilizar, cuando exista, el ensayo autorizado de cero, una y tres capturas de la tarea 4.1 de replays. Comparar utilidad, errores, bytes y consumo comunicado o ausente. Mantener el recorrido textual aunque la integración visual se descarte.

### D. ¿Hay progreso fuera de la revisión?

Separar oportunidades nuevas de puntos repetidos. Definir antes del ensayo la competencia, la señal observable, el contexto comparable y qué cuenta como ayuda. Comparar reconocimiento y ejecución por separado, con ejemplos contrarios y exclusiones. Una preferencia por un método y una mejora observada son resultados distintos. Quedan por validar la cantidad mínima de evidencia por competencia y el criterio de vigencia entre parches. Hasta entonces mostrar casos y límites sin clasificar dominio automáticamente.

## Activación sobre 202d4fc

La solicitud del jugador activa el recorrido textual. La PR #73 integró 1.1–1.3 de replays. Se conserva ReviewPoint v1 en conversación v2, con partida e instante relativos al perfil, y Agreement v2 con versiones previas. Un plan anterior sin acuerdo sigue admitiendo revisión manual. El turno opcional decision separa initial y contrast. El servidor selecciona los campos antes de construir el prompt y bloquea consultas y escrituras de herramientas para ambas fases. La versión completa de la fuente queda en la instantánea privada del turno. El título, notas, vínculos e historial libre no forman parte de la valoración inicial. El jugador puede revelar el desenlace en su propia pregunta.

Se guarda la guía v1 en web_workspace por partida y versión del acuerdo dentro del perfil. Los borradores y preferencias se indexan por hilo. En restauración se incorporan las entradas ausentes y prevalece la local en colisiones. Las copias anteriores sin estos campos no generan observaciones. Para revertir, conservar una copia actual y recuperar la copia previa en el lector anterior. El esquema estricto anterior puede rechazar preferencias nuevas y la copia previa no incluye cambios posteriores.

### Criterio propuesto para el experimento D

Antes de clasificar progreso hay que acordar la señal observable con el jugador. Para una salida de línea se requiere una alternativa real y evidencia de la oleada y del coste. Para una congelación, una descripción verificable de la oleada. Una baja o un objetivo por sí solos no son oportunidades. La pregunta neutra no da la respuesta. Una pista, ejemplo resuelto o solución anterior a la identificación impide acreditar reconocimiento espontáneo en ese caso. Reabrir o corregir una jugada conserva la oportunidad original. El conocimiento expresado no implica ejecución.

Comparar únicamente la misma competencia, rol, campeón, parche, contexto y versión de ejercicio. Separar reconocimiento y ejecución, asistidos y autónomos. Una ejecución no observada queda excluida aunque el resultado sea favorable. Mostrar 0 de 2 cuando hubo dos ocasiones evaluables sin aciertos y «sin oportunidades» ante denominador cero. Una fuente corregida requiere nueva revisión. No asignar niveles ni atribuir causalidad. Quedan por acordar el mínimo de casos y la vigencia entre parches.

### Cobertura pendiente

No se amplía la ingestión. Daño acumulado no identifica una habilidad esquivada, un guardián no demuestra visibilidad efectiva y una posición a 720 no sitúa al jugador en 754. La integración con el reproductor y el experimento C siguen condicionados por las tareas de replays. El contraste con un proveedor simulado verifica la selección y las instrucciones. La calidad pedagógica requiere respuestas reales y el dictamen del jugador.

## Experimentos reproducibles del segundo tramo

Linux x64, Node 22.23.4. Desde web, ejecutar `npm test`. La prueba «decisión a 12:34» de `tests/coach-context.test.ts` usa SQLite con un proveedor simulado. Las pruebas de `tests/learning-evidence.test.ts` comparan fuentes y casos sintéticos en memoria.

| Caso A | Evidencia y límite | Bytes UTF-8 |
| --- | --- | --- |
| Salida al río | Dos desenlaces, misma entrada inicial y consecuencias distintas. Muestras 720 y 780, objetivo 770 e instante 754. | Prompt inicial 696, contraste 1325, aclaración de retirada 700 |
| Muerte densa | El selector anterior pierde la muerte 13. El nuevo la conserva en el puesto 12 y desplaza una entrada recuperable. En el puesto 12 original no hay omisiones. | JSON de evidencia anterior 6861 y ventana de contraste 1684 |
| Congelación | Petición de pista, reconocimiento autónomo y rectificación en el experimento D. | Prompt con pista 683 |
| Habilidad esquivada | Sin imagen ni evidencia del lanzamiento. Sigue abierta. | Prompt 686 |

Diez solicitudes simuladas, una por pregunta. Ninguna consulta externa. Los bytes del prompt excluyen instrucciones, herramientas y transporte. Los paquetes de evidencia comparan proyecciones diferentes. Modelo real, coste y consumo desconocidos. Falta comparar a ciegas las tres variantes de respuesta del experimento A con el mismo presupuesto.

B. En seis pares sintéticos se varió un hecho por pareja. El guardián común no distinguió ninguna. Añadir daño identificado distinguió el origen del impacto en una pareja. La posición de otro participante a 720 resolvió otra pregunta sobre ese mismo segundo. Siguieron abiertas la posición a 754, la atención al mapa, la diferencia entre esquiva y falta de lanzamiento y la oleada. Son contraejemplos construidos, sin estimación de frecuencia ni justificación para ampliar la ingestión.

D. Dos perfiles con identificadores coincidentes, segundo cero, reintento, reapertura, corrección y fuente sustituida. El primer reconocimiento se rectifica a asistido. Una repetición sin pista no cuenta como caso autónomo. Otra serie ofrece un acierto de ejecución entre tres casos y dos reconocimientos con ejecución fallida en partidas distintas. Se propone ensayar la acción, sin atribuir causalidad. Dos partidas distintas solo activan la sugerencia experimental. El ensayo no fija un umbral de dominio ni escribe en el perfil. Antes de persistir, validar la identificación de oportunidades que compartan segundo y la continuidad de las rectificaciones.
