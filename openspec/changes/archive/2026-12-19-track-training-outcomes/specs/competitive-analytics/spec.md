## ADDED Requirements

### Requirement: Evaluación longitudinal de objetivos

El jugador SHALL poder revisar un objetivo con una definición, sentido, umbral práctico, línea base y ventanas posteriores fijadas antes de consultar el resultado. La evaluación SHALL mostrar sesiones, partidas, cobertura e incertidumbre donde el método esté validado. La aplicación declarada SHALL conservarse como dato separado.

#### Scenario: Cambio pequeño o evidencia insuficiente

- **WHEN** las ventanas posteriores tienen un cambio por debajo del umbral práctico o incumplen elegibilidad
- **THEN** la revisión explica la magnitud o la insuficiencia y evita calificar la mejora como sostenida

#### Scenario: Dos ventanas respaldan el cambio

- **WHEN** ambas ventanas posteriores cumplen el protocolo de cobertura, independencia y magnitud acordado
- **THEN** Plan, Evolución y Coach muestran el mismo cambio observado, versiones y citas, con la incertidumbre aplicable y sin atribuir causalidad al ejercicio

#### Scenario: Umbral práctico de supervivencia

- **WHEN** la referencia tiene 50 muertes en diez partidas y los dos bloques siguientes tienen 45 y 35 con cobertura completa y sesiones independientes
- **THEN** se muestran descensos de 0,5 y 1,5 muertes por partida y se explica que solo el segundo alcanza el umbral de una muerte menos por partida

### Requirement: Seguimiento de ajustes al entrenamiento

La revisión SHALL enlazar el objetivo, versiones, evidencia y decisión confirmada de continuar, ajustar o cerrar. SHALL describir el cambio como observado y limitar su inferencia al diseño validado.

#### Scenario: Ajuste de un objetivo

- **WHEN** el jugador confirma un ajuste tras revisar dos o más ventanas posteriores elegibles
- **THEN** el ajuste conserva la evaluación anterior y registra la siguiente comprobación con su evidencia

#### Scenario: Corrección y reintento

- **WHEN** se corrige una partida tras guardar una revisión de un seguimiento abierto o se reintenta una decisión ya confirmada
- **THEN** la revisión anterior sigue siendo consultable con fecha y fuentes, la lectura actual señala las correcciones y el reintento no duplica la decisión
