## Purpose

Permitir al jugador trabajar con el coach, revisar qué datos apoyan una respuesta y llevar ejercicios y lecturas al plan del perfil activo.

## Requirements

### Requirement: Conversación persistente por perfil

El Coach SHALL guardar conversaciones, mensajes y el contexto asociado al turno en el perfil activo. Un reintento de la misma pregunta con el mismo identificador y contexto SHALL recuperar el resultado del turno original.

#### Scenario: Recuperar un turno tras perder la conexión del navegador

- **WHEN** se interrumpe el flujo del navegador y el proveedor termina el turno
- **THEN** al reabrir la conversación se recupera el resultado guardado y se mantiene un único par de mensajes para ese turno.

#### Scenario: Conservar un nombre manual

- **WHEN** el jugador renombra una conversación mientras se prepara un título automático
- **THEN** el nombre manual prevalece tras completar la respuesta y recargar la página.

#### Scenario: Recuperar un borrador propio

- **WHEN** el jugador selecciona otra conversación y vuelve a la anterior
- **THEN** recupera su pregunta sin enviar y la selección de contexto de esa conversación.

### Requirement: Evidencia de la cuenta y límites de observación

El Coach SHALL construir el contexto del turno con datos autorizados del perfil, conservar la procedencia de las observaciones y hacer visible el contexto de la respuesta. Las referencias a partidas, eventos, instantáneas y objetivos SHALL resolverse contra los registros del perfil activo.

#### Scenario: Abrir una referencia del turno

- **WHEN** una respuesta contiene una referencia a un evento disponible de la cuenta
- **THEN** la interfaz presenta una etiqueta legible y permite abrir la partida en el punto de revisión correspondiente.

#### Scenario: Evidencia ausente o de otra cuenta

- **WHEN** una referencia carece de datos válidos o pertenece a otro perfil
- **THEN** la aplicación la trata como no disponible.

#### Scenario: Adjuntar una comparación desde Evolución

- **WHEN** el jugador envía al Coach una comparación del indicador, los bloques, los filtros y los casos mostrados en Evolución
- **THEN** el servidor recompone esos datos para el perfil activo, guarda su contexto si sigue siendo válido y comunica un error recuperable si cambió el conjunto de datos.

#### Scenario: Preparar un primer plan sin partidas

- **WHEN** el jugador inicia un turno de planificación con el perfil configurado y sin historial
- **THEN** el contexto comunica que faltan observaciones y permite preparar el plan con el perfil y las declaraciones disponibles.

### Requirement: Propuestas y cambios de objetivos del coach

El Coach SHALL presentar propuestas pendientes con el alcance visible. Toda herramienta de escritura SHALL preparar una propuesta. El servidor SHALL exigir confirmación explícita de su versión desde el perfil activo, validar el rol cuando corresponda y aplicar cada propuesta una sola vez. Los efectos de una misma propuesta SHALL guardarse juntos.

#### Scenario: Aplicar una sugerencia desde el chat

- **WHEN** el jugador confirma una propuesta pendiente y repite esa misma acción
- **THEN** el plan contiene un único objetivo procedente de la propuesta.

#### Scenario: Guardar un plan durante el turno

- **WHEN** el jugador confirma el plan propuesto con uno o dos ejercicios y los objetivos actuales a sustituir
- **THEN** el servidor activa los nuevos objetivos, archiva los objetivos sustituidos y las vistas Plan y Evolución recuperan ese estado.

#### Scenario: Llamada de escritura sin confirmación

- **WHEN** una herramienta prepara un objetivo, plan, revisión, título o seguimiento, o se recibe una petición con el perfil o versión incorrectos
- **THEN** el servidor rechaza la mutación y muestra la propuesta para revisión cuando corresponda.

#### Scenario: Conflicto con una edición concurrente

- **WHEN** otra operación modifica el contexto después de leerlo y antes de guardar el plan
- **THEN** se preserva el contexto más reciente y la operación de plan comunica el conflicto.

#### Scenario: Rechazar una propuesta

- **WHEN** el jugador rechaza la versión visible de una propuesta desde el perfil activo
- **THEN** la propuesta queda rechazada y el objetivo, el plan, el título, la revisión y el seguimiento conservan sus estados anteriores.

#### Scenario: Componente de la operación inválido

- **WHEN** una operación conjunta contiene una revisión válida y un título inválido, o un título válido y una sustitución de objetivo inválida
- **THEN** la operación se rechaza y ambos registros conservan los valores previos.

### Requirement: Lecturas fechadas de entrenamiento

La aplicación SHALL validar las secciones de revisión contra el catálogo de indicadores, preguntas y tipos de momentos admitidos. Una lectura del coach SHALL quedar vinculada a la versión de sus datos de apoyo y aparecer como histórica cuando cambian esas fuentes.

#### Scenario: Revisar un objetivo cualitativo

- **WHEN** el ejercicio carece de un indicador que mida directamente la habilidad
- **THEN** la revisión usa reflexiones o momentos pertinentes y presenta las métricas generales en su vista propia.

#### Scenario: Detectar que una lectura se quedó anterior

- **WHEN** cambian el objetivo, los resúmenes o la cronología de las partidas de apoyo, o se guardan nuevas notas del objetivo
- **THEN** Evolución identifica la lectura anterior y el servidor exige la versión vigente para guardar una nueva lectura.

#### Scenario: Abrir Evolución sin un turno de coach

- **WHEN** el jugador consulta la revisión o cambia los filtros de Evolución
- **THEN** la interfaz actualiza la presentación a partir de los datos guardados, sin iniciar inferencia.

### Requirement: Paquete de contexto manual

El espacio SHALL permitir preparar y descargar un paquete de coaching en JSON con las partidas y los objetivos seleccionados del perfil activo.

#### Scenario: Descargar contexto con el proveedor no conectado

- **WHEN** el jugador selecciona «Paquetes y sesiones anteriores» y prepara el contexto con datos disponibles
- **THEN** puede descargar el paquete sin activar el coach integrado.

### Requirement: Procedencia verificable de observaciones del coach

El Coach SHALL asociar las observaciones estructuradas con fuentes versionadas accesibles al turno y pertenecientes al perfil activo. El visor SHALL identificar si cada fuente corresponde a un dato de Riot, un indicador calculado, una declaración del jugador o material público, y mostrar su cobertura y contexto cuando estén disponibles.

#### Scenario: Abrir el soporte de una observación cuantitativa

- **WHEN** la respuesta cita un indicador válido calculado para dos muestras
- **THEN** el visor recupera su definición, unidad, muestras, cobertura y versión usada en el turno.

#### Scenario: Fuente ajena, fabricada o posterior al turno

- **WHEN** una observación enumera una fuente que el turno no recibió o que pertenece a otro perfil
- **THEN** el visor indica que el respaldo está sin verificar y el servidor impide publicar un enlace con esa referencia.

#### Scenario: Corrección posterior de la cronología

- **WHEN** se modifica una cronología usada por un turno ya guardado
- **THEN** la consulta del turno conserva la versión histórica y el estado de la fuente refleja que existe una versión más reciente.

### Requirement: Recomendaciones proporcionales a la evidencia

Al producir recomendaciones, el Coach SHALL distinguir los hechos observados, las declaraciones del jugador y las interpretaciones. La incertidumbre, la falta de cobertura y la ausencia de identificación causal SHALL quedar reflejadas cuando afecten a la recomendación.

#### Scenario: Una mejora coincide con cambio de parche y cohorte

- **WHEN** el jugador pregunta si el ejercicio causó una variación observada y las muestras presentan cambios de campeón o parche
- **THEN** el coach describe la asociación y sus límites, y presenta un ejercicio o revisión con un criterio verificable.

#### Scenario: Una afirmación carece de respaldo disponible

- **WHEN** el sistema detecta que un resultado numérico estructurado carece de soporte en los datos del turno
- **THEN** identifica el resultado como no verificado antes de usarlo para recomendar un cambio de plan.

### Requirement: Descubrimiento dialogado de prioridades

El Coach SHALL preguntar qué quiere conseguir el jugador, admitir que aún no lo sepa y contrastar sus inquietudes con la evidencia del perfil. SHALL explicar su recomendación por su relevancia para la meta, recurrencia, posibilidad de practicar y solidez de los ejemplos. El jugador SHALL poder corregir la interpretación, elegir otra prioridad o aplazar la decisión.

#### Scenario: Sin una idea inicial

- **WHEN** el jugador elige «No sé por dónde empezar» y hay historial pertinente
- **THEN** el Coach explica qué revisó, destaca una prioridad candidata con ejemplos que se pueden abrir y pregunta si encaja antes de preparar el ejercicio

#### Scenario: Otra prioridad parece más útil

- **WHEN** el jugador sospecha un problema y los datos sugieren otra explicación
- **THEN** el Coach expone qué respalda y qué limita cada hipótesis, pide el contexto que podría cambiar su recomendación y respeta la elección del jugador

#### Scenario: Una partida aislada o datos insuficientes

- **WHEN** el historial no permite acreditar un patrón
- **THEN** el Coach distingue una observación aislada de una recurrencia y propone una pregunta o una práctica exploratoria sin inventar una debilidad ni exigir un historial mínimo para conversar

### Requirement: Acuerdo de entrenamiento y revisión de sesión

El Coach SHALL proponer en lenguaje del jugador qué problema trabajar, cuándo actuar, qué hacer, qué registrar, cómo valorar el resultado y cuándo revisar, ajustar o cerrar. SHALL permitir criterios cuantitativos, cualitativos o mixtos y conservar la decisión del jugador mediante las propuestas confirmadas del perfil.

#### Scenario: Preparar un ejercicio propio

- **WHEN** el jugador acepta explorar una habilidad que no figura en las categorías iniciales
- **THEN** puede acordar un ejercicio con preguntas propias o indicadores derivados verificables y revisar la definición antes de activarla sin escoger una categoría predefinida

#### Scenario: Acordar qué practicar primero

- **WHEN** el plan propuesto mantiene varios ejercicios activos
- **THEN** el Coach explica cuál recomienda para la siguiente partida y por qué, y el jugador puede elegir otro antes de confirmar la prioridad que mostrará Inicio

#### Scenario: Ejercicio sin plazo numérico

- **WHEN** se acuerda revisar una habilidad cuando se presente una situación concreta, sin fijar un número de partidas
- **THEN** tanto el alta manual como la propuesta del Coach conservan esa condición al confirmar y recargar, sin añadir un plazo ni un indicador por defecto
- **AND** mencionar muertes al explicar otra inquietud no activa un seguimiento de supervivencia ni añade ejemplos irrelevantes a la revisión

#### Scenario: Pedir un consejo para la siguiente partida

- **WHEN** el jugador solicita expresamente un consejo breve sobre la partida elegida, con o sin reflexión
- **THEN** el Coach comunica una observación respaldada o el límite de la evidencia y propone una acción concreta ligada al ejercicio para la siguiente partida
- **AND** el turno no declara una tendencia a partir de una sola partida, no modifica el acuerdo ni da por revisada la sesión

#### Scenario: Revisar una sesión y adaptar el ejercicio

- **WHEN** el jugador solicita revisar las partidas elegidas con un plan activo
- **THEN** el Coach recupera el ejercicio vigente, las partidas, los registros y la revisión previa, distingue resultado de aplicación y explica qué mantendría o cambiaría y por qué
- **AND** si faltan datos determinantes pide el contexto necesario y deja el acuerdo vigente hasta que se confirme una decisión

#### Scenario: Reintentar una revisión solicitada

- **WHEN** la misma solicitud de revisión se repite por doble pulsación o por recuperación de la respuesta
- **THEN** se recupera un único turno del perfil correspondiente con las partidas elegidas sin lanzar otra inferencia

#### Scenario: Cerrar y pasar a otra prioridad

- **WHEN** el jugador y el Coach revisan el criterio de cierre y el jugador confirma cerrar
- **THEN** se guarda el motivo con la evidencia y se ofrece retomar otra inquietud o revisar nuevas prioridades sin activar automáticamente otro ejercicio

### Requirement: Reaparición de un problema superado

Solo durante una revisión de sesión solicitada, el Coach SHALL señalar la reaparición de un problema cerrado por logro cuando la evidencia posterior al cierre sea suficiente según el acuerdo personal. SHALL mostrar las jugadas, explicar su importancia frente a la prioridad actual y proponer retomarlo solo si lo justifica. La propuesta SHALL requerir confirmación explícita.

#### Scenario: Reaparición respaldada por la sesión

- **WHEN** las partidas seleccionadas muestran de nuevo el patrón en situaciones comparables y cumplen el criterio de evidencia del acuerdo cerrado
- **THEN** el Coach enlaza el cierre y las jugadas posteriores, explica qué se ha repetido y si conviene retomar el problema aunque el ejercicio actual trate otra habilidad
- **AND** comunica su recomendación en el mismo turno sin emitir alertas ni activar ejercicios

#### Scenario: Observación aislada o evidencia insuficiente

- **WHEN** solo se observa una jugada aislada, falta contexto determinante o las partidas quedan fuera del ámbito del acuerdo
- **THEN** el Coach evita afirmar que ha vuelto el problema o proponer su reactivación y puede pedir una aclaración pertinente durante la revisión

#### Scenario: Decidir si se retoma la práctica

- **WHEN** el jugador recibe una propuesta para retomar un problema superado
- **THEN** aplazarla o rechazarla conserva el cierre y el plan vigente
- **AND** confirmarla inicia una nueva etapa vinculada al cierre anterior y aplica únicamente los cambios de prioridad que el jugador haya aceptado
