## Purpose

Describir el rendimiento de una cuenta, comparar sus bloques de partidas y seguir sus objetivos de entrenamiento con evidencia observable.

## Requirements

### Requirement: Muestras de entrenamiento y valores ausentes

El sistema SHALL excluir de las muestras de entrenamiento las partidas no elegibles y las colas conocidas distintas de Solo/Dúo. SHALL deduplicar por identificador y conservar la compatibilidad con partidas históricas elegibles cuya cola se desconoce. Las agregaciones descriptivas SHALL indicar el número de observaciones de cada indicador y distinguir los valores ausentes de los ceros observados.

#### Scenario: Historial con varias colas y partidas repetidas

- **WHEN** el historial contiene dos copias de una partida Solo/Dúo, una partida Flex y una partida elegible sin cola en un respaldo histórico
- **THEN** la muestra tiene dos partidas, una Solo/Dúo y una de cola histórica desconocida

#### Scenario: Indicador parcialmente observado

- **WHEN** dos partidas elegibles tienen un cero observado y un valor ausente para el mismo indicador
- **THEN** el agregado de ese indicador cuenta una observación y conserva el cero

### Requirement: Tasas por exposición temporal acumulada

El sistema SHALL calcular las tasas de muerte por fase como el número total de muertes de la fase multiplicado por 600 y dividido por la exposición total en segundos. SHALL incluir solo partidas con cronología fiable y duración superior al inicio de la fase. Las muertes después de 14:00 SHALL usar el límite estricto y las muertes desde 20:00 SHALL incluir el instante del inicio.

#### Scenario: Dos partidas aportan distinta duración a la fase

- **WHEN** desde 20:00 una partida aporta 300 segundos y dos muertes, otra aporta 900 segundos y una muerte, y una tercera no tiene cronología reconciliada
- **THEN** la tasa es 1,5 muertes por diez minutos calculada a partir de la exposición de 1200 segundos

#### Scenario: Ninguna exposición medible

- **WHEN** todas las partidas acaban antes de la fase o carecen de evidencia reconciliada
- **THEN** la tasa de esa fase queda ausente

### Requirement: Indicadores de punto temporal

Evolución y los agregados de cohortes del Coach SHALL aceptar diferencias de oro, CS y experiencia a 10 o 14 minutos cuando la cronología es fiable y la muestra del rival de rol está dentro de 15 segundos del punto solicitado. SHALL preservar el signo y los ceros observados. Una muestra sin evidencia suficiente SHALL quedar ausente del agregado y de su número de observaciones.

#### Scenario: Desfases en los límites

- **WHEN** dos muestras por lo demás válidas están a 15 y a 16 segundos de su punto temporal, respectivamente
- **THEN** Evolución utiliza la primera y deja ausente el indicador de la segunda
- **AND** el agregado de cohortes del Coach refleja una observación y utiliza el valor de la primera

#### Scenario: Valor numérico sin evidencia admisible

- **WHEN** un resumen conserva un valor numérico a 10 o 14 minutos pero carece de muestra dentro del margen o de cronología fiable
- **THEN** ese valor queda ausente de Evolución, del agregado del Coach y de la diferencia entre cohortes cuando deja una de ellas sin observaciones válidas

#### Scenario: Cero y diferencias negativas verificadas

- **WHEN** una cohorte contiene una diferencia de oro observada de cero y otra de menos 200, ambas con cronología fiable y muestras que cumplen el margen
- **THEN** el agregado del Coach cuenta dos observaciones y su media es de menos 100 de oro

### Requirement: Comparación descriptiva de ventanas personales

Evolución SHALL comparar ventanas disjuntas de la cuenta activa bajo los filtros elegidos. La línea base SHALL incluir partidas hasta la activación del objetivo inclusive y la práctica las posteriores. Cada bloque SHALL completar el tamaño solicitado con al menos cinco valores válidos y un 80 % de cobertura. Cada bloque SHALL aportar al menos diez minutos de exposición para indicadores por fase. Evolución SHALL advertir diferencias de composición por campeón o parche.

#### Scenario: Ventana con datos insuficientes

- **WHEN** una ventana solicitada de diez partidas contiene solo siete valores válidos
- **THEN** el cambio del indicador queda ausente y la interfaz expone el requisito de cobertura

#### Scenario: Umbral alcanzado con composición distinta

- **WHEN** ambas ventanas cumplen los mínimos y difieren en su composición de campeones o parches
- **THEN** la diferencia observada se acompaña de la advertencia de composición

### Requirement: Seguimiento de objetivos y revisión

El sistema SHALL contar las partidas elegibles de cada objetivo iniciadas estrictamente después de su activación y dentro de su campeón y rol cuando estén configurados. SHALL mostrar que corresponde una revisión solo para objetivos activos con un umbral válido alcanzado. SHALL distinguir partidas jugadas, partidas revisadas y declaraciones de aplicación en una reflexión.

#### Scenario: Límite de activación y reflexión

- **WHEN** la cuenta tiene una partida iniciada en el instante de activación y una partida posterior elegible con una reflexión que declara haber aplicado el ejercicio
- **THEN** el progreso cuenta solo la partida posterior y registra su reflexión como una aplicación declarada

#### Scenario: Objetivo pausado

- **WHEN** un objetivo con umbral de revisión alcanzado queda pausado
- **THEN** la cuenta conserva el progreso y el objetivo deja de indicar que la revisión está pendiente

#### Scenario: Ejercicio cualitativo

- **WHEN** el objetivo describe una habilidad sin un indicador observable seleccionado
- **THEN** la revisión ofrece reflexiones pertinentes y presenta las estadísticas generales como contexto cuando se consultan

### Requirement: Elegibilidad compartida de los valores agregados

El sistema SHALL aplicar la misma regla de elegibilidad en Evolución y en cada agregado del Coach para una métrica compartida. Los puntos fijos publicados requieren una cronología válida y un desfase absoluto de hasta 15 s.

#### Scenario: Límites y dominios

- **WHEN** se procesa la misma partida con un punto válido con valor cero, un punto a 15:16, CS/min negativo y participación en bajas superior a 100 %
- **THEN** ambos consumidores cuentan el cero válido y excluyen del tamaño efectivo los valores fuera de tolerancia o dominio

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
