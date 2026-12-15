## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Recomendaciones proporcionales a la evidencia

Al producir recomendaciones, el Coach SHALL distinguir los hechos observados, las declaraciones del jugador y las interpretaciones. La incertidumbre, la falta de cobertura y la ausencia de identificación causal SHALL quedar reflejadas cuando afecten a la recomendación.

#### Scenario: Una mejora coincide con cambio de parche y cohorte

- **WHEN** el jugador pregunta si el ejercicio causó una variación observada y las muestras presentan cambios de campeón o parche
- **THEN** el coach describe la asociación y sus límites, y presenta un ejercicio o revisión con un criterio verificable.

#### Scenario: Una afirmación carece de respaldo disponible

- **WHEN** el sistema detecta que un resultado numérico estructurado carece de soporte en los datos del turno
- **THEN** identifica el resultado como no verificado antes de usarlo para recomendar un cambio de plan.
