## Purpose

Revisar el marcador de una partida y ubicar jugadas en la cronología con su evidencia y sus límites.

## Requirements

### Requirement: Marcador y métricas de partida

El sistema SHALL mostrar el resultado, duración, campeón, rol y marcador del participante de la cuenta activa. SHALL conservar como ausentes las métricas de marcador que la fuente no permite calcular.

#### Scenario: Métrica sin dato de origen

- **WHEN** la fuente omite el recuento de súbditos de un participante
- **THEN** el sistema muestra los indicadores de marcador disponibles y conserva como ausentes el recuento y la tasa de súbditos de ese participante

### Requirement: Integridad de los eventos temporales

El sistema SHALL vincular eventos y muestras a su partida y conservar un identificador estable para cada evidencia normalizada. Las métricas de eventos SHALL requerir una cronología reconciliada con el marcador y una cobertura temporal que alcance el inicio y el final.

#### Scenario: Cronología sin confirmar

- **WHEN** el historial contiene una partida con marcador y una cronología ausente, incompleta o con muertes que discrepan del marcador
- **THEN** los datos disponibles del marcador siguen siendo utilizables y el recuento de muertes por fase queda ausente

#### Scenario: Cronología con un identificador de otra partida

- **WHEN** Riot devuelve la cronología con un identificador distinto al de la partida solicitada
- **THEN** el sistema rechaza esa cronología

#### Scenario: Eventos repetidos en una cronología de Riot

- **WHEN** un mismo evento de Riot aparece dos veces en la cronología
- **THEN** el sistema contabiliza un evento y conserva el mismo identificador que si la fuente lo hubiera devuelto una sola vez

#### Scenario: Cronología importada con una referencia inexistente

- **WHEN** el respaldo de una partida referencia una muestra o un evento que el documento no contiene
- **THEN** el sistema rechaza esa importación

### Requirement: Comparación puntual con el rival de rol

El sistema SHALL acompañar las diferencias de oro, CS y experiencia en un punto de la cronología con el desfase de la muestra respecto al tiempo solicitado. SHALL mantener ausentes las diferencias cuando la partida terminó antes del punto o la evidencia carece de un rival de rol único.

#### Scenario: Falta una comparación de carril válida

- **WHEN** se consulta el minuto 20 en una partida terminada antes de 20:00 o sin un rival de rol único
- **THEN** las diferencias de oro, CS y experiencia del minuto quedan ausentes

### Requirement: Evidencia para revisar jugadas

El sistema SHALL distinguir los eventos registrados de las muestras y las secuencias derivadas. Para revisar una muerte, el estado anterior y el posterior SHALL proceder de muestras con tiempos estrictamente anteriores y posteriores cuando estén disponibles. El contexto espacial SHALL expresar proximidad al lugar de la muerte respecto a la última muestra anterior disponible y registrar su desfase. Las secuencias SHALL servir como candidatos de revisión y SHALL expresar su cobertura temporal.

#### Scenario: Evento y muestra simultáneos

- **WHEN** una muerte registrada tiene una muestra exactamente en su instante y muestras válidas a ambos lados
- **THEN** el sistema utiliza las muestras estrictamente anterior y posterior para describir esos estados

#### Scenario: Cambio de recursos después de una jugada

- **WHEN** se calculan cambios de recursos tras un evento de ventaja
- **THEN** el intervalo de cálculo solo incluye muestras dentro de la ventana posterior al evento

#### Scenario: Proximidad espacial antes de una muerte

- **WHEN** la muerte y una muestra anterior contienen posiciones suficientes
- **THEN** la evidencia espacial identifica el origen de las posiciones, el desfase y el radio utilizado, y describe proximidad como información para revisar la jugada

### Requirement: Revisión con un vídeo aportado por el usuario

El sistema SHALL permitir asociar una URL HTTP o HTTPS de VOD y un desfase en segundos a una partida. SHALL permitir abrir un archivo de vídeo compatible en el navegador mediante una URL local.

#### Scenario: Archivo de vídeo y momento de juego

- **WHEN** el usuario abre un archivo de vídeo compatible en el navegador y solicita ir a un momento de la partida
- **THEN** el reproductor usa el instante del juego más el desfase de vídeo, con un mínimo de cero segundos

### Requirement: Elegibilidad de los candidatos derivados de revisión

El detalle y el Coach SHALL aplicar la misma condición de reconciliación de cronología al publicar candidatos de revisión.

#### Scenario: Cronología incoherente

- **WHEN** el marcador y los eventos no reconcilian, aunque existan secuencias derivadas guardadas
- **THEN** ambos consumidores excluyen esos candidatos y el detalle mantiene el marcador disponible con el motivo de la exclusión
