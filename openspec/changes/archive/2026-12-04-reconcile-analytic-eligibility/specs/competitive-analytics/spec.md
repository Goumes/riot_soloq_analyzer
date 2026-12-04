## ADDED Requirements

### Requirement: Elegibilidad compartida de los valores agregados

El sistema SHALL aplicar la misma regla de elegibilidad en Evolución y en cada agregado del Coach para una métrica compartida. Los puntos fijos publicados requieren una cronología válida y un desfase absoluto de hasta 15 s.

#### Scenario: Límites y dominios

- **WHEN** se procesa la misma partida con un punto válido con valor cero, un punto a 15:16, CS/min negativo y participación en bajas superior a 100 %
- **THEN** ambos consumidores cuentan el cero válido y excluyen del tamaño efectivo los valores fuera de tolerancia o dominio
