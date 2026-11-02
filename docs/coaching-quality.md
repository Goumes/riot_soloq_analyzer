# Coaching claro y planes desde la conversación

El problema no era sólo la jerga técnica: algunas respuestas ponían nombres abstractos a acciones de juego y acumulaban demasiadas condiciones en una frase. La pauta compartida de redacción ahora está en `web/lib/domain/coach-language.ts` y se aplica a las respuestas, los objetivos guardados y los paquetes exportables.

## Decisiones de lenguaje

- Explicar qué mirar y qué hacer. «Después de ganar la pelea, decide si sigues, te retiras o vuelves a base» resulta más concreto que «decisión de salida».
- Mantener palabras habituales de LoL como farmear, oleada o ADC. Evitar expresiones como «exposición para farmear» cuando se puede describir acercarse a los súbditos y quedar al alcance del rival.
- Dar una acción principal por ejercicio. Los objetivos guardados usan un título breve, dos o tres frases para practicar y una o dos para revisarlo. El detalle adicional depende de la pregunta.
- Explicar a qué se refiere cada condición. Si una situación no aparece, se puede anotar «no pasó» y seguir jugando con normalidad.
- Mantener los límites de los datos, sin repetir un informe de advertencias en cada respuesta. Las victorias y el número de partidas no confirman aprendizaje.
- Mostrar las entidades de espacio de Markdown como espacios. No interpretar HTML ni reescribir el historial guardado; conservar la resolución segura de referencias.

Se han revisado también textos de Plan, Evolución, sus indicadores, los accesos al coach y Datos. Se mantienen las fórmulas, los filtros y las condiciones para comparar partidas.

## El coach prepara y guarda el plan

Antes, `propose_goal` sólo dejaba un borrador para añadirlo con un botón. Esa opción se conserva para consejos y sugerencias. `save_training_plan` permite guardar y activar uno o dos objetivos cuando el jugador lo pide o acepta hacerlo durante el chat.

Cada objetivo puede incluir ejercicio, habilidad, indicadores, cómo revisarlo y tras cuántas partidas. La aplicación asigna el rol y la fecha de inicio desde el entrenamiento real. No se crean porcentajes ni puntuaciones para habilidades sin medida directa. El coach puede preparar el primer plan aunque aún no haya partidas.

Los objetivos sustituidos se archivan cuando el jugador pide cambiar el plan. Sólo se pueden sustituir los del rol actual. El contexto completo se actualiza con una transacción y control de edición concurrente, se conserva una revisión anterior y los reintentos no duplican objetivos. Una sugerencia pendiente se puede guardar desde la conversación sin crear otra copia.

El chat muestra qué ha quedado guardado y actualiza su selección. Inicio, Plan y Evolución consultan los mismos objetivos. Las copias antiguas siguen siendo compatibles: los nuevos campos de propuesta son opcionales y no hay tablas nuevas.

## Validación de la respuesta

Se realizaron cuatro conversaciones reales con `gpt-6.1-sol`, esfuerzo `high`, mediante el puente y el backend de la aplicación. Se utilizaron SQLite, almacenamiento y un perfil sintéticos aislados, sin modificar las cuentas ni partidas existentes:

1. Explicar las tres expresiones señaladas por el usuario. La respuesta dio ejemplos de seguir o retirarse, acercarse a un súbdito y anotar que una situación no apareció.
2. Preparar y guardar un primer plan de mid sin historial. El agente consultó su contexto, llamó a la herramienta de guardado y creó un objetivo activo con cuatro partidas y revisión manual.
3. Continuar la conversación diciendo que se jugaron cuatro partidas y sólo se practicó en una. El agente mantuvo la distinción entre jugar, practicar y aprender, y recuperó el objetivo guardado.
4. Repetir el plan después del primer ajuste de longitud. El ejercicio guardado pasó de una explicación extensa a tres frases; se comprobó el objetivo real y su fecha de activación.

Las pruebas automáticas cubren guardado y reemplazo, campos inválidos, rol ajeno, reintentos, aprobación de una sugerencia en el chat, conflictos de edición, copia/restauración, conversación sin partidas y espacios codificados. El recorrido de navegador comprueba que un objetivo guardado se ve sin formulario en Plan y Evolución, persiste al recargar y no desborda el móvil. La evaluación real no implica que toda respuesta futura tenga una redacción idéntica: la generación sigue siendo variable.

## Limpieza

Se revisaron referencias e importaciones del frontend, backend, puente, cliente de League y scripts. Se retiraron los auxiliares sin consumidores `compareWindows`, `championArtwork` y `average`, y 58 selectores del antiguo panel ilustrado de Inicio. La comparación vigente mantiene la cobertura de partidas duplicadas y grupos independientes. Se separó la persistencia de planes en `coach-plan.ts`, se compartió la política de lenguaje y se evitó repetirla dentro del JSON del chat. No se añaden dependencias ni se cambian autenticación, modelo, repeticiones o formato de datos.

La pauta de usar instrucciones concretas y ejemplos sigue la [documentación oficial de OpenAI sobre prompts](https://developers.openai.com/api/docs/guides/prompt-engineering). El contrato de herramientas mantiene nombres, argumentos y resultados explícitos, conforme a la [guía oficial de Codex](https://developers.openai.com/cookbook/examples/gpt-5/codex_prompting_guide); se conserva el modelo solicitado.
