## Purpose

Consultar la trayectoria competitiva de la cuenta activa a partir de observaciones fechadas de rango y LP.

## Requirements

### Requirement: Captura de observaciones por cuenta y cola

El sistema SHALL asociar las observaciones válidas de rango a la cuenta consultada y guardar su instante UTC y su cola. SHALL distinguir una respuesta válida sin rango de un error de consulta. La captura de rango en una sincronización de partidas SHALL ser independiente del éxito de esa sincronización.

#### Scenario: Respuesta vacía o fallo de Riot

- **WHEN** Riot devuelve una lista válida vacía para la cuenta consultada
- **THEN** la trayectoria registra una observación sin rango para las colas admitidas

#### Scenario: Fallo al consultar rango durante la sincronización

- **WHEN** termina una sincronización de partidas pero falla la consulta de rango
- **THEN** las partidas sincronizadas y las observaciones anteriores permanecen disponibles

### Requirement: Trayectoria filtrable y cambios comparables

La trayectoria SHALL ofrecer filtros por cola, temporada identificable e intervalo de 30 días, 90 días o todo el historial. SHALL distinguir el último rango observado, el pico del intervalo y el cambio comparable. SHALL expresar ascensos o descensos como cambios de posición y calcular la resta de LP entre extremos comparables en la misma posición.

#### Scenario: Ascenso entre dos observaciones

- **WHEN** dos observaciones comparables de una cola pasan de Oro II a Oro I
- **THEN** el cambio se presenta como un ascenso de Oro II a Oro I y el pico del intervalo refleja Oro I

#### Scenario: Fecha de cambio de temporada sin clasificación

- **WHEN** una observación está fechada en una transición ambigua del calendario disponible
- **THEN** se puede consultar en todo el historial y queda fuera de los filtros de temporada

#### Scenario: Separación de Solo/Dúo y Flex

- **WHEN** una cuenta tiene observaciones de las dos colas y el usuario selecciona Flex
- **THEN** el rango más reciente y la trayectoria reflejan las observaciones de Flex

### Requirement: Discontinuidades de rango

La trayectoria SHALL marcar períodos sin observaciones comparables y omitir el cambio acumulado cuando se cruce una discontinuidad. Esto incluye la falta de una posición comprobable, los intervalos de más de 14 días, el descenso de los contadores de victorias o derrotas y los reinicios documentados en el calendario disponible.

#### Scenario: Hueco entre dos observaciones

- **WHEN** dos posiciones de la misma cola se observaron con más de 14 días de diferencia
- **THEN** ambas aparecen como observaciones separadas y el cambio entre ellas queda sin calcular

### Requirement: Partidas registradas entre observaciones

El sistema SHALL enlazar las partidas distintas de la cola seleccionada que finalizaron después del instante inicial y hasta el instante final, inclusive. SHALL presentar los LP como datos de una observación de rango.

#### Scenario: Límites del intervalo y colas distintas

- **WHEN** una partida Flex termina exactamente en la observación final y otra partida termina en el mismo instante en Solo/Dúo
- **THEN** el intervalo Flex enlaza solo la partida Flex y su enlace abre el contexto de la partida
