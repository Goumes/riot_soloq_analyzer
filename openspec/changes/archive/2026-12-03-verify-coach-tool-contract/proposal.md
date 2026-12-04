## Why

El puente anuncia las entradas de `get_pattern_examples` al proveedor y el servidor web vuelve a validar los argumentos antes de buscar partidas. Una diferencia en los patrones o límites que admite cada componente puede rechazar una consulta válida durante un turno.

## What Changes

- Documentar el contrato de solicitud de `get_pattern_examples` y verificarlo con el mismo conjunto de casos en las suites de Python y TypeScript.

### Dependencies

- `define-domain-model` establece los términos del dominio y las relaciones de la evidencia de partidas.

## Capabilities

### Modified Capabilities

- `coach-bridge` incorpora el contrato verificable de argumentos para consultar ejemplos de un patrón.

## Impact

Añade pruebas a las suites existentes. Las comprobaciones usan datos sintéticos, un turno local preparado en la prueba y los validadores actuales.
