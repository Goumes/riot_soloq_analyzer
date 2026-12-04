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

### Requirement: Estado de cobertura en la trayectoria

La trayectoria SHALL señalar los tramos sin continuidad entre observaciones de la cola y periodo seleccionados. SHALL mostrar los instantes de los extremos y el motivo con una alternativa de texto consultable por teclado. SHALL presentar el rango y los LP con la resolución de cada observación fechada.

#### Scenario: Tramo sin instantáneas

- **WHEN** dos posiciones consecutivas de la cola seleccionada se observaron con más de 14 días de diferencia
- **THEN** la gráfica interrumpe la línea y señala el tramo entre ambas fechas, que también se puede consultar por teclado con su motivo

#### Scenario: Reinicio dentro del periodo seleccionado

- **WHEN** el calendario de Riot documenta un reinicio aplicable a la cuenta entre dos posiciones consecutivas del periodo seleccionado
- **THEN** la trayectoria identifica el tramo como un reinicio y el cambio acumulado del periodo queda sin calcular

#### Scenario: Filtro con un solo extremo del tramo

- **WHEN** un filtro deja el punto inicial del tramo fuera del periodo y el punto final dentro
- **THEN** el tramo queda fuera de la cobertura mostrada en la selección

### Requirement: Procedencia de observaciones de rango

La trayectoria SHALL distinguir el origen declarado de League-V4 y los registros heredados de una copia de seguridad. SHALL mostrar la procedencia al elegir una observación mediante el gráfico o el selector accesible. Las posiciones representadas SHALL usar símbolos distintos según su procedencia.

#### Scenario: Una observación de cero LP procede de una copia antigua

- **WHEN** una fila heredada contiene una posición válida de 0 LP, con fecha y cola reconocidas y sin marcador de League-V4
- **THEN** la trayectoria muestra los 0 LP con el símbolo de copia importada y muestra esa procedencia en el detalle de la observación

#### Scenario: Registros compatibles con distinta procedencia

- **WHEN** una fila heredada y una observación con origen declarado de League-V4 coinciden en cola, fecha, rango, división y LP
- **THEN** aparece una sola posición con el origen declarado de League-V4
