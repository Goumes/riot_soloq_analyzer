## ADDED Requirements

### Requirement: Restauración de copias generadas

La aplicación SHALL admitir hasta 1.500 partidas en una copia completa v3 compacta, con un máximo de 25 MiB para la descarga y sujeta al presupuesto de la transacción. SHALL conservar el límite de 1.000 partidas por historial v3. La restauración SHALL conservar los datos y relaciones de la copia en el perfil autorizado.

#### Scenario: Copia que supera el límite de un historial

- **WHEN** el perfil genera una copia completa con 1.001 partidas y referencias a partidas de distintos lotes, dentro de los límites de bytes y escrituras
- **THEN** una restauración en un perfil compatible recupera los datos y referencias de ambos lotes

#### Scenario: Rechazo de una copia fuera de capacidad

- **WHEN** la copia completa supera el máximo de partidas, bytes o escrituras admitido
- **THEN** el servidor devuelve un error de capacidad sin emitir una copia truncada

#### Scenario: Mezcla de contexto en un perfil existente

- **WHEN** la copia completa incluye objetivos, hipótesis, historial o comentarios de coaching nuevos y registros con el mismo identificador que el perfil compatible
- **THEN** se añaden los registros nuevos, se conservan las versiones del perfil existentes y ninguna partida revisada se degrada a pendiente

#### Scenario: Referencias que impedirían restaurar

- **WHEN** los datos del perfil incluyen una anotación o conversación con una referencia que no se puede resolver en la propia copia
- **THEN** la exportación informa de la referencia inválida antes de emitir la descarga

#### Scenario: Fallo al restaurar la copia

- **WHEN** falla una escritura de la transacción de restauración
- **THEN** se informa del fallo y el perfil conserva el progreso anterior
