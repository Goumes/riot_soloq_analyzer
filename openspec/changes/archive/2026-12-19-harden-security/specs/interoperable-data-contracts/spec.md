## MODIFIED Requirements

### Requirement: Contratos verificables entre productores y consumidores

El callback HTTP local de herramientas del Coach SHALL publicar un JSON Schema derivado del validador del servidor. Python y TypeScript SHALL usar la misma forma para transmitir el identificador de conversación, el identificador obligatorio de turno (`run_id`), el nombre de herramienta y sus argumentos.

#### Scenario: Fixture compartido del puente

- **WHEN** el puente Python construye el callback para una herramienta admitida y se usa la misma muestra para comprobar el servidor TypeScript
- **THEN** la solicitud coincide con el contrato derivado y el handler acepta los argumentos compatibles y rechaza los incompatibles

#### Scenario: Representación decimal de un valor entero

- **WHEN** la consulta de ejemplos codifica un límite válido como el número JSON `1.0`
- **THEN** el puente y el servidor lo aceptan como un entero dentro del rango

#### Scenario: Callback sin identificador de turno

- **WHEN** se recibe una solicitud autenticada de herramienta sin `run_id`
- **THEN** el servidor rechaza la solicitud sin acceder a datos de conversación ni ejecutar la herramienta
