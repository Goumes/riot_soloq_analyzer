## Why

La verificación local cubre parte del espacio privado. La identidad alojada, el aislamiento de las operaciones y el límite de confianza del puente necesitan verificaciones conjuntas antes de abrir acceso a invitados.

## What Changes

- Convertir el aislamiento de datos, la ausencia de secretos en respuestas y la confianza del puente local en pruebas integrales de las rutas afectadas.
- Preparar un ensayo de acceso alojado con identidades independientes que pueda ejecutarse en un entorno expresamente autorizado.

### Dependencies

- `establish-data-contracts` delimita campos, errores y datos privados de cada frontera.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`private-data-persistence`](../../specs/private-data-persistence/spec.md) aplica aislamiento y minimización de datos a rutas, cargas y errores.
- [`coach-bridge`](../../specs/coach-bridge/spec.md) restringe las operaciones del proveedor a su contexto local autenticado.

## Impact

Worker, identidad de acceso, API privada, almacén de datos, secretos de proveedores y callbacks locales del bridge.
