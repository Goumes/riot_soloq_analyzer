## ADDED Requirements

### Requirement: Reanudación con progreso y procedencia coherentes

La actualización SHALL identificar el progreso confirmado y la cobertura de los resultados guardados, permitiendo reintentar operaciones incompletas sin duplicar partidas ni degradar evidencia válida.

#### Scenario: Interrupción después de persistir un resultado

- **WHEN** una actualización que ya guardó una partida se interrumpe antes de procesar la siguiente y vuelve a ejecutarse
- **THEN** la partida guardada se recupera una sola vez, su procedencia sigue accesible y la actualización retoma el trabajo incompleto

### Requirement: Consistencia entre actualización e importación

El sistema SHALL mantener un estado coherente cuando una actualización de Riot y una importación actúen sobre el mismo perfil, conservando las relaciones y la evidencia válida ya publicadas.

#### Scenario: Escrituras simultáneas sobre una partida

- **WHEN** una importación y una actualización intentan publicar versiones de una misma partida en el mismo perfil
- **THEN** el resultado final corresponde a una publicación válida, conserva las relaciones y evidencia válida y comunica a cada operación su resultado confirmado o recuperable
