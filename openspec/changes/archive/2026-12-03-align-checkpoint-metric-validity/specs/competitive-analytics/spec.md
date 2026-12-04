## MODIFIED Requirements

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
