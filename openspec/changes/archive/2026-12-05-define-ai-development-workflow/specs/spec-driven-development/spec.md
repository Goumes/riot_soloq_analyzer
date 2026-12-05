# Spec Delta

## MODIFIED Requirements

### Requirement: Continuidad y coordinación

El repositorio SHALL permitir localizar las capacidades afectadas, dependencias, tareas y decisiones de cada cambio sin recurrir a conversaciones anteriores. El procedimiento SHALL identificar el objetivo vigente, la siguiente tarea autorizada y viable, su alcance y su verificación. El cierre SHALL conservar una referencia recuperable y el estado de la evidencia.

#### Scenario: Selección de la siguiente tarea

- **WHEN** un agente empieza una sesión desde una copia del repositorio
- **THEN** puede localizar desde AGENTS.md las especificaciones, los cambios activos, sus tareas y las dependencias que condicionan la próxima tarea
- **AND** puede identificar el objetivo vigente, el alcance autorizado y cómo verificar la primera tarea viable, o el impedimento concreto si no puede avanzar
- **AND** puede distinguir los cambios pausados, aplazados o bloqueados del trabajo disponible

#### Scenario: Reanudación con evidencia previa

- **WHEN** otra sesión retoma una tarea registrada en el repositorio
- **THEN** encuentra el ID de tarea, la rama o SHA, el resultado y la evidencia de las comprobaciones realizadas, y el siguiente paso o bloqueo
- **AND** puede determinar qué resultados siguen siendo aplicables a la revisión retomada

## ADDED Requirements

### Requirement: Ajuste del esfuerzo de desarrollo

El procedimiento SHALL priorizar comprobaciones deterministas, ajustar modelo y esfuerzo a la incertidumbre y al coste de error cuando el entorno lo permita, y reservar la delegación para revisiones independientes imprescindibles o comprobaciones especializadas que puedan cambiar una decisión relevante.

#### Scenario: Tarea acotada o aumento de incertidumbre

- **WHEN** el agente evalúa una tarea acotada con aceptación clara o identifica una decisión de alto impacto durante su ejecución
- **THEN** el procedimiento indica el nivel inicial y cuándo subirlo y reducirlo en función de la decisión pendiente

#### Scenario: Selección de modelo fija

- **WHEN** la sesión no permite cambiar el modelo o el esfuerzo
- **THEN** el procedimiento permite continuar con la selección efectiva y dejar un punto recuperable si compensa cambiar de sesión

#### Scenario: Revisión que requiere delegación

- **WHEN** el agente principal determina que la evidencia disponible no basta y que una revisión imprescindible o comprobación especializada podría cambiar una decisión relevante
- **THEN** el encargo al subagente identifica la pregunta, los archivos y la evidencia existente
- **AND** la decisión y su verificación quedan a cargo del agente principal
