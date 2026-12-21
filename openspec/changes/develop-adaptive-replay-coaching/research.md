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
