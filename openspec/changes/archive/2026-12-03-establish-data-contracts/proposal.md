## Why

Los contratos que atraviesan la API, el almacén, el motor y el puente necesitan comprobaciones contra las mismas definiciones para que los componentes puedan evolucionar por separado.

## What Changes

- Inventariar las fronteras y derivar JSON Schema del validador real del callback local del Coach.
- Verificar el productor Python y el consumidor TypeScript con la misma muestra. Probar v3 y la migración SQL preservando la dependencia explícita de los objetos R2 antiguos.

### Dependencies

- `define-domain-model` establece identidades, unidades y datos ausentes.
- `verify-coach-tool-contract` deja un patrón ejecutable para contrastar Python y TypeScript.
- `repair-backup-roundtrip` verifica la restauración de la copia v3 dentro de los límites publicados.

## Capabilities

### New Capabilities

- [`interoperable-data-contracts`](specs/interoperable-data-contracts/spec.md) protege traslados entre componentes y versiones.

### Modified Capabilities

## Impact

Primera entrega centrada en el callback HTTP del Coach, la compatibilidad v3 y la actualización de SQL. Los demás contratos se amplían al definir su consumidor y estabilidad.
