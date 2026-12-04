## ADDED Requirements

### Requirement: Restauración de perfiles segmentados

El sistema SHALL poder exportar y restaurar el perfil autorizado mediante una representación versionada dentro de límites publicados. La integridad SHALL comprobarse antes de publicar la restauración completa y el mismo segmento SHALL poder reenviarse sin duplicar registros.

#### Scenario: Interrupción y reintento

- **WHEN** se restaura una copia sintética que supera 1500 partidas y se interrumpe o modifica un segmento
- **THEN** el perfil queda en una versión consistente, un segmento manipulado se rechaza y el reintento con datos válidos recupera una copia equivalente
