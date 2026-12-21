## ADDED Requirements

### Requirement: Dirección compartida de la revisión

El jugador SHALL poder preparar a petición una revisión guiada, explorar libremente y centrarse en una competencia o ejercicio. La sesión SHALL conservar el recorrido, el punto y las preguntas pendientes al cambiar de modalidad. El recorrido por texto SHALL funcionar sin imágenes ni conexión con el reproductor.

#### Scenario: Preparar y retomar una sesión

- **WHEN** el jugador pide una guía, interrumpe el segundo punto para consultar otro instante y vuelve a la guía
- **THEN** puede comprobar la razón de cada selección, recuperar la pregunta pendiente del segundo punto y volver a la consulta libre
- **AND** navegar, cambiar de modalidad o reabrir la sesión no solicita inferencia ni adjunta imágenes

#### Scenario: Trabajar una dificultad concreta

- **WHEN** se elige practicar rotaciones y la partida carece de oportunidades verificables
- **THEN** el Coach explica la cobertura y ofrece elegir un instante o cambiar el foco sin atribuir un fallo ni modificar el ejercicio

### Requirement: Enseñanza adaptativa y diálogo sobre alternativas

El Coach SHALL combinar explicación y preguntas según la preferencia actual, el conocimiento demostrado, el contexto y la dificultad. SHALL permitir pedir una respuesta directa, cuestionar supuestos y comparar alternativas con costes, riesgos e incertidumbre.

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
