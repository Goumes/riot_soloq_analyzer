## ADDED Requirements

### Requirement: Restauración de perfiles segmentados

El servicio SQLite local SHALL poder exportar y restaurar el perfil autorizado mediante una representación versionada dentro de límites publicados. La integridad SHALL comprobarse antes de publicar la restauración completa y el mismo segmento SHALL poder reenviarse sin duplicar registros.

#### Scenario: Interrupción y reintento

- **WHEN** se restaura una copia sintética que supera 1500 partidas y se interrumpe o modifica un segmento
- **THEN** el perfil queda en una versión consistente, un segmento manipulado se rechaza y el reintento con datos válidos recupera una copia equivalente

#### Scenario: Continuación de una transferencia interrumpida

- **WHEN** se vuelve a seleccionar la misma copia en el mismo perfil tras interrumpir su transferencia
- **THEN** el servicio local vuelve a verificar el manifiesto y admite los segmentos pendientes desde el último punto verificado de la sesión

#### Scenario: Destino ajeno o inconsistente

- **WHEN** el destino pertenece a otra cuenta o un registro de la copia referencia evidencia ausente
- **THEN** se rechaza la restauración y se conserva la versión previa del perfil
