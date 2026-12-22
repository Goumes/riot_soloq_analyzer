## ADDED Requirements

### Requirement: Conversación integrada en la tarea del jugador

El Coach SHALL ofrecer la misma experiencia de conversación en la vista completa y en las vistas integradas. SHALL conservar el contexto autorizado del hilo, el historial, el borrador y la respuesta en curso al ampliar o volver. El jugador SHALL poder conectar su cuenta, escribir, leer la respuesta progresiva con formato, cancelar y reintentar desde la conversación.

#### Scenario: Conversar junto al vídeo

- **WHEN** el jugador abre una jugada en una ventana de escritorio con espacio suficiente
- **THEN** ve el vídeo encima de la lista de jugadas y el chat a su lado con la entrada de texto accesible mientras lee el historial
- **AND** sin vídeo puede dedicar ese espacio a conversar y seguir marcando instantes manualmente
- **AND** en una ventana estrecha puede alternar entre la lista y el chat por teclado conservando el punto activo

#### Scenario: Ampliar sin duplicar la conversación

- **WHEN** el jugador amplía el chat de una jugada mientras se genera una respuesta y vuelve a la revisión
- **THEN** conserva el hilo, la jugada, el borrador y el avance de una sola respuesta sin repetir el envío ni revelar hechos posteriores
- **AND** puede interrumpir la respuesta y recuperar el turno tras una desconexión sin duplicar mensajes

#### Scenario: Conectar antes del primer envío

- **WHEN** el jugador escribe desde una jugada sin sesión de ChatGPT
- **THEN** el chat ofrece iniciar la conexión allí mismo y al volver conserva el punto y el texto
- **AND** solo envía la pregunta cuando el jugador lo pide

### Requirement: Lista única de jugadas recuperables

La revisión SHALL reunir las jugadas guiadas y manuales en una lista única. Cada entrada SHALL mostrar el instante, qué observar y su estado en lenguaje de juego. El jugador SHALL poder retomar, descartar, recuperar y regenerar la selección conservando sus conversaciones.

#### Scenario: Elegir una jugada sin conocer el resultado

- **WHEN** el jugador consulta la guía antes de iniciar la conversación
- **THEN** puede distinguir la jugada activa, las pendientes y las revisadas y elegir por la decisión propuesta sin consultar una segunda lista de hilos
- **AND** el Coach distingue el motivo real de selección de la interpretación posterior y reserva los motivos que revelan el desenlace hasta que el jugador pida conocerlo

#### Scenario: Revisar una nota sin anticipar el resultado

- **WHEN** el jugador abre la conversación de una nota y pide valorar una decisión
- **THEN** la valoración inicial excluye la nota retrospectiva
- **AND** al pedir las consecuencias se puede usar el relato actual de esa nota si corresponde al perfil, partida e instante
- **AND** una rectificación invalida los contrastes anteriores basados en la versión sustituida

#### Scenario: Recuperar un punto eliminado por accidente

- **WHEN** el jugador quita un punto desde una acción secundaria
- **THEN** puede deshacerlo o recuperarlo tras reabrir la sesión con su orden, motivo, conversación y borrador
- **AND** regenerar la guía conserva las conversaciones y evita repetir entradas o fusionar hilos distintos del mismo segundo

### Requirement: Dirección compartida de la revisión

El jugador SHALL poder preparar a petición una revisión guiada, explorar libremente y centrarse en una competencia o ejercicio. La sesión SHALL conservar el recorrido, el punto y las preguntas pendientes al cambiar de modalidad. El recorrido por texto SHALL funcionar sin imágenes ni conexión con el reproductor.

#### Scenario: Explorar sin abandonar la guía

- **WHEN** el jugador abre Revisión en una partida terminada sin vídeo
- **THEN** ve las recomendaciones disponibles sin otro paso y puede avanzar por ellas o seleccionar un instante libremente
- **AND** puede desplegar la cronología, abrir una jugada, guardar una nota y retomar la guía con su borrador sin enviar mensajes automáticamente
- **AND** si faltan señales verificables conserva las notas y el marcado manual

#### Scenario: Preparar y retomar una sesión

- **WHEN** el jugador pide una guía, interrumpe el segundo punto para consultar otro instante y vuelve a la guía
- **THEN** puede comprobar la razón de cada selección, recuperar la pregunta pendiente del segundo punto y volver a la consulta libre
- **AND** navegar, cambiar de modalidad o reabrir la sesión no solicita inferencia ni adjunta imágenes

#### Scenario: Trabajar una dificultad concreta

- **WHEN** se elige practicar rotaciones y la partida carece de oportunidades verificables
- **THEN** el Coach explica la cobertura y ofrece elegir un instante o cambiar el foco sin atribuir un fallo ni modificar el ejercicio

### Requirement: Enseñanza adaptativa y diálogo sobre alternativas

El Coach SHALL combinar explicación y preguntas según la preferencia actual, el conocimiento demostrado, el contexto y la dificultad. SHALL permitir pedir una respuesta directa, cuestionar supuestos y comparar alternativas con costes, riesgos e incertidumbre.

#### Scenario: Pedir el desenlace y una mejora en una misma frase

- **WHEN** el jugador pide «Ahora veamos qué pasó y qué podría haber hecho mejor»
- **THEN** el Coach puede contrastar la decisión con los hechos posteriores de la jugada, reservando espacio para evidencia anterior y posterior en ventanas densas
- **AND** una petición negada o una pregunta de mejora sin petición de desenlace mantiene la valoración inicial

#### Scenario: Responder sin repetir la pregunta pendiente

- **WHEN** el Coach pregunta por la oleada y el jugador responde «no me acuerdo» tras consultar otro instante y volver
- **THEN** continúa con alternativas condicionales para esa oleada sin exigir repetir la situación ni usar el desenlace o los mensajes de la otra jugada
- **AND** el jugador puede pedir una pista, una explicación directa o el contraste posterior en el chat sin configurar la modalidad

#### Scenario: Explicar solo las limitaciones que afectan al consejo

- **WHEN** hay más hechos previos de los que caben en la consulta
- **THEN** el Coach prioriza los pertinentes para la decisión y explica en lenguaje de juego qué desconoce si eso cambia la recomendación
- **AND** el jugador puede consultar el respaldo de una afirmación sin que la guía o los mensajes muestren códigos técnicos, páginas de eventos ni recuentos de omisiones

#### Scenario: Una misma jugada con necesidades diferentes

- **WHEN** un jugador pide aprender un concepto y otro ya lo explica correctamente pero duda al aplicarlo
- **THEN** el primero recibe una explicación con ejemplo y el segundo puede razonar sobre una señal concreta antes de conocer el desenlace
- **AND** ambos pueden pedir una respuesta directa sin superar un cuestionario

#### Scenario: El jugador corrige una premisa

- **WHEN** el jugador aclara que quería cubrir una retirada en lugar de disputar el objetivo
- **THEN** el Coach identifica la intención como declaración, revisa las alternativas afectadas, reconoce aciertos y señala qué conclusiones cambian o siguen abiertas

### Requirement: Aprendizaje longitudinal y transferencia

El Coach SHALL distinguir por competencia conocimiento, reconocimiento, decisión, ejecución, consistencia y autonomía. SHALL mostrar evidencia, contexto, grado de ayuda e incertidumbre y revisar la utilidad del método de enseñanza con oportunidades posteriores comparables. Los cambios del plan SHALL requerir aceptación explícita.

#### Scenario: Reconocimiento con ayuda

- **WHEN** el jugador identifica una congelación después de una pista y vuelve a revisar la misma jugada
- **THEN** consta un único caso con ayuda y quedan sin evaluar la ejecución en partida y el reconocimiento autónomo

#### Scenario: Comprobar la transferencia

- **WHEN** se cierra una sesión y posteriormente se revisan partidas con el mismo ejercicio
- **THEN** el cierre distingue fortalezas, prioridad y práctica propuesta con señal observable y criterio de revisión
- **AND** el seguimiento identifica oportunidades comparables, casos evaluables, exclusiones y ayudas, diferencia cero aciertos de cero oportunidades y evita atribuir causalidad al método

#### Scenario: Revisar una estrategia de enseñanza

- **WHEN** el jugador reconoce una situación en revisión pero sigue teniendo dificultades verificadas para ejecutarla en partidas comparables
- **THEN** el Coach explica la discrepancia y propone cambiar la práctica o el tipo de ayuda conservando el acuerdo vigente si se rechaza o queda pendiente
