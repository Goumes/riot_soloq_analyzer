## Why

La verificación local cubre el aislamiento del Worker con identidades emuladas. El escritorio reutiliza esa evidencia y comprueba su frontera nativa por separado. La identidad alojada exige una verificación real al retomar ese modo.

## What Changes

- Convertir el aislamiento de datos, la ausencia de secretos en respuestas y la confianza del puente local en pruebas integrales de las rutas afectadas.
- Exigir identificación inequívoca del turno en el contrato de herramientas del puente.
- Trasladar la prueba con proveedor real al roadmap para una futura oferta de perfiles alojados. El archivo cubre las pruebas emuladas y locales.

### Dependencies

- `establish-data-contracts` delimita campos, errores y datos privados de cada frontera.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`private-data-persistence`](../../../specs/private-data-persistence/spec.md) aplica aislamiento y minimización de datos a rutas, cargas y errores.
- [`coach-bridge`](../../../specs/coach-bridge/spec.md) restringe las operaciones del proveedor a su contexto local autenticado.
- [`interoperable-data-contracts`](../../../specs/interoperable-data-contracts/spec.md) exige `run_id` en la llamada autenticada de herramientas.

## Impact

Worker, identidad de acceso, API privada, almacén de datos, secretos de proveedores y callbacks locales del bridge.
