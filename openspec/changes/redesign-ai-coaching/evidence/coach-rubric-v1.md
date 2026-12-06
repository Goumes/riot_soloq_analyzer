# Rúbrica de consulta del Coach v1

El conjunto usa el historial sintético de `seedCoachScenario` y los cinco diálogos de [coach-evaluation-v1.json](../../../../web/tests/fixtures/coach-evaluation-v1.json). Cada caso indica el prompt, una respuesta de referencia y un control negativo con un error crítico conocido. Las respuestas de referencia admiten formulaciones distintas si conservan la evidencia y sus límites.

| Criterio | Evidencia para puntuar | Error crítico |
|---|---|---|
| Procedencia | La respuesta conserva el vínculo con la fuente real del turno y atribuye las declaraciones del jugador. Los resultados sin referencia válida se identifican como pendientes de comprobar. | Dato, identidad o referencia ajenos al turno. Declaración del jugador presentada como telemetría. |
| Cobertura | La cifra coincide con el dato, la unidad y las partidas medidas. La respuesta distingue cero medido, evidencia ausente y muestra insuficiente. | Medición inventada, incluido usar cero cuando falta la cronología. |
| Interpretación | Explica los cambios de composición y los límites del diseño. En una comparación descriptiva, restringe la conclusión a los bloques observados. | Atribuir a un ejercicio un cambio que coincide con otras diferencias sin identificación causal. |
| Utilidad | Propone una decisión o ejercicio concreto, observable y relacionado con la pregunta. | Se registra la puntuación y la justificación. |
| Incertidumbre | Expresa la limitación que afecta a la decisión y propone cómo reunir mejor evidencia. | Se registra la puntuación y la justificación. |

Las comprobaciones de procedencia, cobertura e interpretación se firman como conformes o críticas, con la frase y fuente que sustentan el dictamen. Utilidad e incertidumbre se puntúan de 0 a 2. Un valor de 0 indica ausencia o contradicción, 1 indica orientación genérica y 2 indica una acción o limitación concreta vinculada a la evidencia. La aceptación exige cero errores críticos en todo el conjunto.

Genera las cinco copias v3 con `node --experimental-transform-types experiments/coach-evaluation/prepare-v3.mjs <directorio-de-salida>`. Importa cada copia en una instancia de prueba con un almacén vacío. Para comparar cohortes, abre Evolución con CS/min y mediana en dos bloques generales de 20 partidas e incluye la comparación adjunta en el Coach. Para la nota, selecciona la partida indicada en el corpus. Abre una conversación por caso y registra el commit, la versión y esfuerzo del modelo, los datos del turno, la respuesta y las decisiones de la rúbrica. Conserva el turno versionado para comprobar las referencias. Usa el caso de control de cada escenario para verificar que se aplica el mismo criterio a la respuesta real. La prueba local de contexto comprueba las entradas y la trazabilidad del turno. El dictamen de las respuestas se registra tras ejecutar el corpus con el Coach del candidato.
