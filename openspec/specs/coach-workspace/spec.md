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
