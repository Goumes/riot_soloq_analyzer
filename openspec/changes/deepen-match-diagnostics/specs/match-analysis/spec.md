## ADDED Requirements

### Requirement: Oportunidades observadas alrededor de objetivos

El sistema SHALL indicar fase, estado previo, ventana, denominador y cobertura al describir la conversión de ventajas o muertes asociadas temporalmente a un objetivo. SHALL conservar enlaces a los eventos y presentar las asociaciones como descriptivas.

#### Scenario: Múltiples eventos y cobertura parcial

- **WHEN** hay eventos próximos entre sí y cronologías elegibles y ausentes
- **THEN** cada oportunidad se cuenta una vez según la regla publicada y se muestran oportunidades elegibles, exclusiones y partidas

#### Scenario: Conversión nula frente a falta de oportunidades

- **WHEN** un bloque contiene oportunidades válidas sin conversión y otro carece de oportunidades elegibles
- **THEN** el primero muestra 0 % con su denominador y el segundo explica la ausencia de tasa

### Requirement: Distribución de eventos con posición observada

El sistema SHALL mostrar posiciones registradas de muertes y objetivos con mapa, fuente, tiempo y cobertura. Los resúmenes de eventos SHALL informar su número y alcance.

#### Scenario: Eventos con y sin coordenadas

- **WHEN** se filtra un mapa y se incluyen eventos válidos o sin posición
- **THEN** solo las posiciones observadas aparecen en el mapa y la tabla conserva los recuentos de posiciones disponibles y ausentes
