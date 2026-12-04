## ADDED Requirements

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
