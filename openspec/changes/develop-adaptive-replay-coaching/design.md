# Design

## Context

La [propuesta](proposal.md) amplía el recorrido por texto de [review-replays-with-coach](../review-replays-with-coach/design.md). La ficha ya fija partida y segundo, el servidor selecciona antecedentes y el plan registra acuerdos. La [investigación](research.md) identifica límites de las muestras y del contexto enviado al modelo.

## Goals / Non-Goals

**Acordado con el jugador.** Coaching integral, dirección compartida, pedagogía adaptativa y memoria longitudinal para desarrollar criterio, consistencia y autonomía. La profundidad depende de la pregunta y la evidencia. Una duda concreta puede resolverse en una intervención breve.

**Fuera de alcance.** Ayuda durante partidas en curso, lectura de memoria, inferencia continua, acceso adicional a Riot, grabación, perfiles psicológicos y cambios de objetivos sin consentimiento. La evaluación de capturas opcionales continúa en el cambio de replays.

## Decisions

Las siguientes decisiones de diseño son propuestas comprobables. Quedan abiertos el formato físico de almacenamiento, los umbrales de evidencia y las fuentes adicionales.

### 1. Conservar dos recorridos dentro de la misma sesión

El jugador elige iniciar una guía, consultar un instante o practicar un ejercicio. En la guía, el Coach ofrece una lista breve y editable de jugadas con motivo, fuente y relación con el objetivo. Incluir aciertos cuando estén respaldados. Evitar seleccionar únicamente muertes o derrotas. Si no hay objetivo, explicar el criterio empleado y permitir cambiarlo.

Guardar el orden, la posición de retorno, la pregunta pendiente y las referencias a los hilos por punto. La exploración libre puede abrir un hilo diferente. Volver restaura la guía sin mezclar mensajes. El foco en una competencia filtra la selección y puede retirarse. Preparar o preguntar requiere una acción explícita. Navegar solo recupera información local.

### 2. Separar decisión, ejecución y desenlace

| Paso | Operación | Límite |
| --- | --- | --- |
| Fijar | Resolver perfil, partida terminada, segundo y versión de evidencia. | El reloj manual sigue disponible. |
| Reconstruir | Seleccionar muestras previas, eventos relevantes y fuentes con tiempos. | Señalar antigüedad y qué información podía desconocer el jugador. |
| Preguntar | Aclarar intención o un dato que cambiaría la recomendación. | Admitir «no lo recuerdo» y razonar por escenarios. |
| Valorar | Comparar la acción y alternativas plausibles, costes y señales para elegir. | Excluir del contexto inicial desenlace, marcador final, anotaciones retrospectivas y antecedentes que revelen el futuro de esa jugada. |
| Contrastar | Al solicitarlo, presentar hechos posteriores, ejecución y aprendizaje. | Identificar supuestos y evitar prometer el resultado de otra acción. |

El servidor filtra antes de invocar al modelo. Una instrucción de ignorar el resultado sería insuficiente. Distinguir precisión del evento y del punto en segundos. Si no puede establecerse el orden dentro de un segundo, marcarlo como incierto. Una selección motivada por una muerte futura puede revelar el desenlace en su título. Ofrecer un título neutral en la fase inicial y explicar la selección al contrastar. Si el propio jugador ya contó el resultado, reconocer ese límite.

### 3. Adaptar el diálogo sin encasillar al jugador

Priorizar la petición actual. Ante un concepto nuevo, explicar la señal y dar un ejemplo. Si ya hay reconocimiento con ayuda, preguntar qué haría antes de ofrecer pistas. Si comprende la alternativa pero le cuesta ejecutarla, practicar la acción. Usar experiencia con campeón y posición solo cuando esté documentada. Pedir aclaraciones de una en una cuando cambien el análisis. Permitir pasar a una respuesta directa y cuestionar cualquier conclusión.

Ejemplo sintético a 12:34. El jugador quiere acudir al dragón. La última muestra del carril es de 12:00. Preguntar por la oleada si condiciona el coste de salir. Si el jugador recuerda que entraba bajo torre, etiquetar su relato y comparar recogerla, cubrir la retirada o rotar según los apoyos disponibles. Sin esa respuesta, conservar alternativas condicionales. Una victoria posterior en el río no demuestra que la salida fuese razonable.

### 4. Registrar oportunidades, ayudas y correcciones

Usar una observación por perfil, competencia, partida y oportunidad identificable. Enlazar segundo, contexto, fuentes y sus versiones, declaración del jugador, método, ayuda recibida, interpretación, confianza razonada y rectificación. Revisitar un punto aporta contexto al mismo caso. Reintentar un turno no duplica el caso. Las fuentes invalidadas obligan a revisar las conclusiones derivadas.

| Dimensión | Evidencia que interesa | Límite |
| --- | --- | --- |
| Conocimiento | Explica un principio con sus palabras. | Repetir una respuesta aporta evidencia débil. |
| Reconocimiento | Detecta la oportunidad en revisión. | Distinguir señal espontánea de pista. |
| Decisión | Justifica una opción con información disponible entonces. | El resultado no identifica la intención. |
| Ejecución | La acción es observable y concuerda con la intención declarada. | Sin observación suficiente queda sin evaluar. |
| Consistencia | Repite el comportamiento en oportunidades comparables. | Mostrar tamaño, periodo y exclusiones. |
| Autonomía | Identifica y corrige el problema sin ayuda en casos nuevos. | Reabrir una jugada conocida no acredita transferencia. |

Preferir un resumen por dimensión con ejemplos y contraejemplos frente a una puntuación global. Los estados de aprendizaje propuestos van de sin evaluar a dominio autónomo. Pueden coexistir avances y dificultades. La falta de nuevas muestras mantiene la incertidumbre. Toda conclusión puede corregirse, perder vigencia o revisarse con evidencia contraria.

### 5. Cerrar el ciclo con el plan existente

El cierre reúne un acierto si lo hay, una prioridad razonada, una señal reconocible y una práctica verificable. Proponer antes de modificar el acuerdo. Por ejemplo, antes de rotar, identificar la dirección de la oleada y el coste de salir. En la siguiente revisión registrar si reconoció la señal espontáneamente, con ayuda o si no se puede evaluar.

Definir con antelación qué oportunidades son comparables por rol, contexto y versión del ejercicio. Mostrar casos favorables sobre evaluables, excluidos y motivo. Contrastar la ayuda necesaria en casos nuevos. Si falta evidencia, pedir más ejemplos. Si persiste una dificultad, ensayar otro método y revisar después. La comparación observacional orienta una propuesta y no prueba causalidad.

## Risks / Trade-offs

- **Contexto incompleto.** Reservar espacio al punto seleccionado, fuentes y cobertura. Paginar lo restante. Medir bytes, solicitudes y consumo comunicado.
- **Sesgo de confirmación.** Buscar evidencia contraria y ofrecer correcciones. Mantener separadas hipótesis, declaraciones y conclusiones confirmadas.
- **Privacidad y coste.** Resolver perfil y referencias en el servidor. Enviar al puente solo antecedentes pertinentes. Mantener imágenes fuera del perfil, registros y copias.
- **Dependencias externas.** La falta de verificación del modo desactiva controles y capturas. El análisis textual conserva su acceso manual.

## Migration Plan

Antes de escribir datos nuevos, acordar versión y compatibilidad de las copias con el responsable del contrato de replays. Probar lectura antigua, restauración completa y segmentada, referencias ausentes y cambio de perfil. Conservar copia previa. Para revertir, desactivar el recorrido adaptativo, preservar los registros y usar un lector compatible o restaurar la copia previa informando de los cambios posteriores que se perderían.
