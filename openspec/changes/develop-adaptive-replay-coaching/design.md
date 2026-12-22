# Design

## Context

La [propuesta](proposal.md) amplía el recorrido por texto de [review-replays-with-coach](../review-replays-with-coach/design.md). La ficha ya fija partida y segundo, el servidor selecciona antecedentes y el plan registra acuerdos. La [investigación](research.md) identifica límites de las muestras y del contexto enviado al modelo.

## Goals / Non-Goals

**Acordado con el jugador.** Coaching integral, dirección compartida, pedagogía adaptativa y memoria longitudinal para desarrollar criterio, consistencia y autonomía. La profundidad depende de la pregunta y la evidencia. Una duda concreta puede resolverse en una intervención breve.

**Fuera de alcance.** Ayuda durante partidas en curso, lectura de memoria, inferencia continua, acceso adicional a Riot, grabación, perfiles psicológicos y cambios de objetivos sin consentimiento. La evaluación de capturas opcionales continúa en el cambio de replays.

## Decisions

La distribución y la interacción del chat se acordaron tras el [ensayo en Windows](windows.md). Quedan abiertos el formato físico de almacenamiento, los umbrales de evidencia y las fuentes adicionales.

### Conversación compartida y distribución en Vídeo

Extraer de `CoachChat` un `CoachChatWidget` con historial, formato de mensajes, referencias, respuesta progresiva, entrada de texto, conexión, cancelación y reintento. Compartir la gestión del turno y del borrador por perfil e hilo entre la vista compacta y la ampliada. Al ampliar, conservar el texto, el foco y la posición de lectura. Una respuesta en curso mantiene un único envío y solo puede actualizar el hilo de origen.

Cada pantalla aporta el contexto pertinente. Coach de IA mantiene el explorador de conversaciones y el plan. Revisión fija la partida y la jugada. Entrenamiento aporta la versión del ejercicio, Evolución su selección de datos e Inicio el perfil para una consulta breve. Al abrir la misma conversación desde dos pantallas se conserva su alcance, incluida la protección del desenlace. La configuración de modelo y consumo sigue disponible en acciones secundarias.

Esquema de referencia con contenido sintético. Las etiquetas ilustran decisiones que deben estar respaldadas por la partida.

```text
┌─────────────────────────────────────┬──────────────────────────────────┐
│ Tristana · Revisión de partida      │ Coach                  Ampliar ⋯ │
│                                     │                                  │
│             Reproductor             │ Tienes oro para gastar. ¿Cómo    │
│                                     │ estaba la oleada al decidir      │
│ ▶ ━━━━━━━━━━━●━━━━━━━━━━━━ 30:09    │ si volver a base?                │
├─────────────────────────────────────┤                                  │
│ Jugadas de la revisión              │                  No me acuerdo.  │
│ ✓ 26:40  Dónde colocarte            │                                  │
│ ● 30:09  Cuándo volver a base       │ Veamos qué cambiaría si venía    │
│ ○ 32:34  Preparar el objetivo       │ hacia ti.                        │
│                                     │                                  │
│ + Marcar jugada                     │ [ Escribe al Coach…     Enviar ] │
└─────────────────────────────────────┴──────────────────────────────────┘
```

En escritorio, mantener la conversación a la derecha y el vídeo sobre la lista a la izquierda. Desplazar el historial dejando la entrada a mano. Sin vídeo, dar el espacio libre al chat y mantener el marcado manual. Con poco ancho, permitir alternar entre la lista y la conversación con el instante visible y retorno por teclado. Expresar el estado de cada jugada con una etiqueta accesible además del indicador visual.

### Captura rápida tras la prueba de Revisión

La ficha presenta Resumen y Revisión. Los enlaces antiguos a datos completos llegan a Resumen. Conservar la exportación del perfil. Reservar la grabación aportada para Opciones de revisión y mantener el acceso a grabaciones guardadas. La repetición oficial depende de la verificación de Windows del cambio anterior.

Una nota requiere solo texto. Usar partida y selección confirmada, incluido 0:00, y el objetivo de entrada si lo hay. Desglosar localmente frases explícitas de intención y alternativa, detectar preguntas y conservar el relato original. Mantener el origen como declaración del jugador. Sin inferencias silenciosas ni atribución de práctica o acierto. Permitir corregir el contexto, editar las notas anteriores y revisar una nota con minuto desde su conversación.

Separar los borradores por hilo o, en ausencia de hilo, por objetivo e instante. Al contrastar una nota, recuperar únicamente su texto, intención y alternativa en el perfil y momento verificados. Conservar para lectura los contrastes de una nota modificada sin reutilizarlos como contexto. La valoración inicial sigue excluyendo el relato retrospectivo.

### 1. Conservar dos recorridos dentro de la misma sesión

El jugador elige iniciar una guía, consultar un instante o practicar un ejercicio. En la guía, el Coach ofrece una lista breve y editable de jugadas con motivo, fuente y relación con el objetivo. Incluir aciertos cuando estén respaldados. Evitar seleccionar únicamente muertes o derrotas. Si no hay objetivo, explicar el criterio empleado y permitir cambiarlo.

Una sola entrada por jugada abre o retoma su hilo. Integrar las consultas manuales en la misma lista. Conservar hilos distintos aunque compartan segundo. Distinguir el punto activo, los pendientes y los ya revisados. Abrir una jugada no acredita aprendizaje. El jugador puede marcar otra sin perder la posición de retorno, la pregunta ni el borrador anterior.

Separar abrir de quitar. Llevar quitar y regenerar al menú secundario. Ofrecer deshacer inmediato y restauración posterior con orden, motivo e hilo originales. Al regenerar, reutilizar los vínculos vigentes, respetar los descartes y dejar accesibles las conversaciones anteriores. Marcar referencias invalidadas sin reasignarlas a otra jugada.

La pestaña Revisión reúne Cronología, Revisión y notas y Vídeo. Derivar la guía local al entrar sin escribir hilos hasta elegir. Avanzar por recomendaciones y retomar el último punto guiado tras explorar otra marca. Abrir la cronología con sus resultados y las notas bajo demanda junto al mismo chat. Permitir anotar el instante seleccionado y conservar borradores separados. Los enlaces anteriores llegan a la sección correspondiente. El vídeo local es opcional y el control oficial sigue condicionado a la verificación del host. Acordar o retirar el foco conversando. Interpretar «dame una pista», «explícamelo tú» y «veamos qué pasó» en el hilo activo sin exigir configurar selectores. Ante ambigüedad, mantener oculto el desenlace. Reservar la confirmación para conclusiones relevantes. Preparar la selección local, navegar, conectar y reabrir no envían preguntas. Si falta conexión, permitir iniciarla desde el chat y conservar el borrador hasta el envío explícito.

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

**Memoria de la jugada.** Separar lo que el jugador puede releer de lo que recibe el modelo. El servidor reconstruye el diálogo previo compatible con el perfil, hilo, punto, versión de evidencia y fase. Conservar la pregunta pendiente, la intención declarada, correcciones y ayudas previas. Ante «no me acuerdo», recuperar a qué se refería la pregunta. Excluir turnos retrospectivos, valoraciones de otra jugada y datos de versiones invalidadas. Si no se conoce la procedencia de un turno antiguo, conservarlo para lectura y pedir solo la aclaración imprescindible. Cambiar de vista nunca amplía el acceso a herramientas ni a hechos posteriores.

**Explicación de la selección.** Distinguir la razón registrada para elegir un instante de una hipótesis pedagógica posterior. Si la razón revela el resultado, ofrecer una pregunta basada en señales previas y reservar la razón completa para el contraste. Si la guía eligió el punto por una muerte, el oro disponible puede sugerir hablar de una compra, pero no justifica afirmar que motivó la selección.

**Lenguaje de juego.** Priorizar señales pertinentes y próximas al punto dentro de la fase permitida. Evitar que una ráfaga de compras desplace un hecho decisivo. Conservar fuentes, tiempos, recortes y versiones para verificación. Permitir consultar la evidencia adicional vinculada a la jugada con referencias legibles. La conversación y la guía prescinden de códigos, paginación, recuentos de omisiones y mensajes técnicos rutinarios. Expresar la antigüedad de forma aproximada solo si afecta al consejo. Por ejemplo, «Hace medio minuto estabas en línea. ¿Seguías allí cuando empezó la pelea?».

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

### Petición de contraste y borrado en escritorio

Aceptar una petición explícita de contraste que empiece por «ahora» o añada una pregunta de mejora. La petición se aplica al mensaje actual. Las negaciones y las preguntas de mejora por sí solas no levantan el límite temporal. Si hay más de doce hechos, en el contraste reservar la jugada elegida, una señal anterior y una posterior cuando existan. El segundo de la decisión sigue teniendo orden incierto.

Confirmar el borrado en la fila de la nota y apartar el borrador de edición cuando un identificador importado coincide con una clave de alta. Al cancelar se conserva la edición. Al confirmar se elimina la nota y su borrador sin borrar el hilo ni los mensajes históricos.
