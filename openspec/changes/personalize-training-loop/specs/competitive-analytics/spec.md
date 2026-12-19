## ADDED Requirements

### Requirement: Criterios de progreso definidos por objetivo

El jugador SHALL poder acordar y versionar un criterio sin depender de una habilidad, indicador, sentido, umbral ni número de partidas prefijados. Los criterios medibles SHALL declarar población, definición, unidad, dirección o rango, referencia, cobertura y condición de revisión. Los cualitativos SHALL precisar qué situación revisar y qué evidencia buscar. La combinación SHALL conservar ambas lecturas.

#### Scenario: Componer una medida sin cambiar el programa

- **WHEN** se acuerda medir la proporción de partidas del rol con diferencia de oro no negativa al minuto diez y se observan valores de 0, −200 y una muestra fuera de tolerancia
- **THEN** la lectura muestra una de dos partidas válidas (50 %), cobertura de dos sobre tres, el motivo de exclusión y los enlaces de origen en Plan, Evolución y Coach

#### Scenario: Relacionar eventos observables

- **WHEN** el ejercicio pregunta en cuántas capturas aliadas de dragón hubo una baja aliada sobre el rival en los 60 segundos previos y hay dos capturas válidas con dos bajas antes de la primera y ninguna antes de la segunda
- **THEN** la lectura cuenta una de dos capturas y permite revisar los eventos sin deducir preparación individual ni causalidad
- **AND** una partida sin capturas aporta cero oportunidades y una cronología inválida queda excluida con su motivo

#### Scenario: Objetivo sin medida directa

- **WHEN** se quiere practicar la comunicación antes de una decisión y las fuentes no registran esa comunicación
- **THEN** el seguimiento admite una pregunta y una revisión cualitativa sin sustituir el criterio por victorias, muertes u otra estadística general

#### Scenario: Definición no verificable

- **WHEN** una regla requiere un dato inexistente, unidades incompatibles o una operación no admitida
- **THEN** el sistema explica qué falta, impide activar ese cálculo y permite reformularlo o acordar una revisión cualitativa

### Requirement: Lectura de cada partida dentro del acuerdo

El sistema SHALL actualizar la lectura tras cada partida elegible sin esperar al cierre de un bloque. SHALL separar observación, práctica declarada, comparación y conclusión longitudinal. Los mínimos de cobertura y supuestos de cada método SHALL mantenerse aunque la revisión personal se solicite antes.

#### Scenario: Primera partida de práctica

- **WHEN** existe una observación válida y todavía falta muestra para una comparación
- **THEN** el jugador ve la partida y su resultado frente a la condición acordada, qué falta para comparar y ninguna conclusión de mejora sostenida

#### Scenario: Ausencia frente a cero

- **WHEN** hay oportunidades válidas sin aciertos, ninguna oportunidad o faltan datos
- **THEN** se distingue 0 % con denominador positivo, ausencia de oportunidad y falta de evidencia, sin penalizar los dos últimos casos

#### Scenario: Cambio del acuerdo

- **WHEN** se confirma un cambio de ejercicio o criterio tras revisar partidas
- **THEN** la práctica posterior usa la nueva versión y la anterior conserva definición, observaciones y decisiones sin mezclar medidas incompatibles

## MODIFIED Requirements

### Requirement: Evaluación longitudinal de objetivos

Para una evaluación longitudinal cuantitativa, el jugador SHALL poder acordar definición, sentido, umbral práctico, línea base y ventanas posteriores antes de consultar el resultado. Los parámetros de supervivencia v1 SHALL conservarse solo en las series de esa versión. La evaluación SHALL mostrar sesiones, partidas, cobertura e incertidumbre donde el método esté validado. La aplicación declarada SHALL conservarse como dato separado.

#### Scenario: Cambio pequeño o evidencia insuficiente

- **WHEN** las ventanas posteriores tienen un cambio por debajo del umbral práctico o incumplen elegibilidad
- **THEN** la revisión explica la magnitud o la insuficiencia y evita calificar la mejora como sostenida

#### Scenario: Dos ventanas respaldan el cambio

- **WHEN** ambas ventanas posteriores cumplen el protocolo de cobertura, independencia y magnitud acordado
- **THEN** Plan, Evolución y Coach muestran el mismo cambio observado, versiones y citas, con la incertidumbre aplicable y sin atribuir causalidad al ejercicio

#### Scenario: Umbral práctico de supervivencia

- **WHEN** una serie histórica de supervivencia v1 con umbral de una muerte menos por partida tiene una referencia de 50 muertes en diez partidas y los dos bloques siguientes tienen 45 y 35 con cobertura completa y sesiones independientes
- **THEN** se muestran descensos de 0,5 y 1,5 muertes por partida y se explica que solo el segundo alcanza el umbral de una muerte menos por partida

#### Scenario: Nuevo objetivo de supervivencia

- **WHEN** el jugador acuerda revisar sus decisiones previas a una pelea con una pregunta cualitativa y conserva una serie v1 de supervivencia
- **THEN** la revisión nueva usa la pregunta acordada sin heredar bloques, umbral ni métrica de la serie v1, que sigue disponible con sus resultados originales
