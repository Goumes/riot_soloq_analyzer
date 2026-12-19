## ADDED Requirements

### Requirement: Correlación autenticada de callbacks del puente

El servicio SHALL comprobar que cada callback autorizado del puente local coincide con el perfil, la conversación y el turno que lo originaron. Los callbacks repetidos SHALL producir un solo efecto persistente.

#### Scenario: El callback no coincide con el turno

- **WHEN** una solicitud autenticada del puente indica una conversación o un turno distinto del autorizado
- **THEN** el callback se rechaza y conserva el resultado y contexto de la conversación

#### Scenario: Se repite un callback válido

- **WHEN** el puente entrega dos veces el resultado del mismo turno autorizado
- **THEN** se conserva un solo resultado persistente del turno
