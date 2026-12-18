## ADDED Requirements

### Requirement: Evaluación longitudinal de objetivos

El jugador SHALL poder revisar un objetivo con una definición, sentido, umbral práctico, línea base y ventanas posteriores fijadas antes de consultar el resultado. La evaluación SHALL mostrar sesiones, partidas, cobertura e incertidumbre donde el método esté validado. La aplicación declarada SHALL conservarse como dato separado.

#### Scenario: Cambio pequeño o evidencia insuficiente

- **WHEN** las ventanas posteriores tienen un cambio por debajo del umbral práctico o incumplen elegibilidad
- **THEN** la revisión explica la magnitud o la insuficiencia y evita calificar la mejora como sostenida

#### Scenario: Dos ventanas respaldan el cambio

- **WHEN** ambas ventanas posteriores cumplen el protocolo de cobertura, independencia y magnitud acordado
- **THEN** Plan, Evolución y Coach muestran el mismo cambio observado, versiones y citas, con la incertidumbre aplicable y sin atribuir causalidad al ejercicio

### Requirement: Seguimiento de ajustes al entrenamiento

La revisión SHALL enlazar el objetivo, versiones, evidencia y decisión confirmada de continuar, ajustar o cerrar. SHALL describir el cambio como observado y limitar su inferencia al diseño validado.

#### Scenario: Ajuste de un objetivo

- **WHEN** el jugador confirma un ajuste tras revisar dos o más ventanas posteriores elegibles
- **THEN** el ajuste conserva la evaluación anterior y registra la siguiente comprobación con su evidencia
