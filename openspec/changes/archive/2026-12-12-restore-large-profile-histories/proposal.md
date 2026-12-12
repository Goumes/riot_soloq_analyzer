# Proposal

## Why

Un perfil puede crecer con varias importaciones y superar los límites de un documento. La protección de la trayectoria de entrenamiento exige un respaldo restaurable para ese perfil.

## What Changes

- Definir una exportación segmentada y versionada, con integridad y restauración reanudable.
- Medir memoria, bytes e invocaciones y fijar los límites soportados. Conservar lectura y restauración del formato v3 dentro de sus límites.

### Dependencies

`repair-backup-roundtrip`, `establish-data-contracts`, `redesign-data-pipeline` y las comprobaciones locales de aislamiento de `harden-security`. La aceptación usa el runtime y el almacén que elija `integrate-tauri-desktop` 1.3. Acordar los metadatos portátiles con `version-analysis-provenance`.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`private-data-persistence`](../../../specs/private-data-persistence/spec.md) incorpora restauración verificable de historiales de varios lotes.

## Impact

API y flujo de copias, almacenamiento, migraciones si hacen falta y presupuestos de recursos. Visión §§11–14 y §17.
