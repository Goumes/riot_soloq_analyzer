## ADDED Requirements

### Requirement: Elegibilidad de los candidatos derivados de revisión

El detalle y el Coach SHALL aplicar la misma condición de reconciliación de cronología al publicar candidatos de revisión.

#### Scenario: Cronología incoherente

- **WHEN** el marcador y los eventos no reconcilian, aunque existan secuencias derivadas guardadas
- **THEN** ambos consumidores excluyen esos candidatos y el detalle mantiene el marcador disponible con el motivo de la exclusión
