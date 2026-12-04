## ADDED Requirements

### Requirement: Lectura accesible de una comparación y sus datos

Al presentar una comparación de entrenamiento, el espacio SHALL identificar el indicador, su unidad, el intervalo y la cobertura de cada bloque. SHALL proporcionar una vista textual o tabular operable con teclado para consultar esos datos y abrir los casos de revisión disponibles.

#### Scenario: Leer la comparación sin interpretar colores

- **WHEN** un jugador consulta una métrica de Evolución con cobertura suficiente en ambos bloques
- **THEN** puede comparar los valores, unidades y periodos en una representación accesible y abrir una partida de apoyo mediante teclado.

#### Scenario: Dato ausente frente a un cero válido

- **WHEN** una comparación contiene una observación de cero y otra sin datos utilizables
- **THEN** la interfaz muestra el cero con su unidad, identifica la observación ausente y explica la limitación de la comparación.

#### Scenario: Conservar el contexto al volver de la partida

- **WHEN** el jugador vuelve desde un detalle abierto desde Evolución
- **THEN** se recuperan el indicador y los filtros seleccionados en el perfil y el foco vuelve al control de evidencia.
