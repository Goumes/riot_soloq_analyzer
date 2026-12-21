## ADDED Requirements

### Requirement: Reconstrucción temporal de una decisión

En una partida terminada del perfil, la revisión SHALL distinguir el instante elegido en segundos de juego, la última observación disponible, el relato del jugador y los hechos posteriores. Cada afirmación sobre la partida SHALL indicar su fuente y tiempo cuando se conozca. La evaluación inicial SHALL poder realizarse sin revelar el desenlace.

#### Scenario: Rotación a 12:34 sin evento coincidente

- **WHEN** se marca el segundo 754 manualmente, hay muestras a 720 y 780 y un objetivo cae a 770
- **THEN** el Coach identifica la primera muestra como 34 segundos anterior, evita atribuir al segundo 754 una posición exacta y reserva el objetivo y la muestra de 780 para el análisis posterior
- **AND** distingue lo registrado de lo que podía ver el jugador y pregunta por la oleada si puede cambiar la recomendación

#### Scenario: Ventana densa

- **WHEN** se selecciona una muerte que ocupa el puesto 13 en la ventana cronológica y solo caben 12 eventos
- **THEN** se conserva la muerte seleccionada, se identifican las omisiones y el jugador puede consultar el contexto restante sin perder el punto

#### Scenario: Cobertura insuficiente

- **WHEN** falta la cronología o contradice el marcador
- **THEN** la revisión explica el límite, conserva el instante y permite razonar con el relato y las fuentes válidas sin presentar ausencias como ceros o hechos observados

#### Scenario: Resultado favorable con riesgo injustificado

- **WHEN** dos ejemplos comparten evidencia previa e intención y solo cambia el resultado posterior
- **THEN** la evaluación de la decisión mantiene los mismos riesgos y alternativas bajo los mismos supuestos y distingue la ejecución y las consecuencias de cada ejemplo
