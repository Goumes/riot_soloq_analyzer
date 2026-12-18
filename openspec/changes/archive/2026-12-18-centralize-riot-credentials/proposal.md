# Proposal

## Why

El candidato Windows utiliza una credencial de Riot configurada en el equipo. La primera entrega al grupo debe permitir la sincronización tras autorizar el acceso de la instalación al servicio, con la clave custodiada por el responsable en el backend.

## What Changes

- Incorporar un servicio HTTPS restringido a equipos de confianza. El servicio custodia la clave en su gestor de secretos y ejecuta las consultas permitidas a Riot.
- Distribuir un instalador que sincroniza mediante ese servicio. **BREAKING** La sincronización del canal de grupo requiere una instalación autorizada sin registro ni inicio de sesión y deja de usar claves de Riot configuradas en el equipo.
- Conservar los perfiles, historiales y copias existentes en SQLite local, incluida su consulta sin conexión.
- Comprobar la exclusión de secretos del repositorio, CI, instalador y superficies de exposición, y acreditar aislamiento, revocación y límites de la cuota compartida.

## Dependencies

- [`integrate-tauri-desktop`](../2026-12-12-integrate-tauri-desktop/tasks.md) aporta el host, SQLite y las pruebas de aislamiento local.
- [`streamline-desktop-delivery`](../2026-12-18-streamline-desktop-delivery/tasks.md#4-publicar-por-hitos) requiere el nuevo transporte integrado y el esquema de credenciales autorizado antes de preparar los bytes definitivos para el grupo.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`desktop-execution`](../../../specs/desktop-execution/spec.md) incorpora el acceso por instalación y la sincronización sin clave de Riot local en el instalador distribuido.
- [`riot-data-ingestion`](../../../specs/riot-data-ingestion/spec.md) incorpora autorización, custodia, validación de operaciones y límites compartidos del backend de sincronización.

## Impact

Afecta al transporte de ingesta, a la autorización del equipo, al empaquetado y a la operación del servicio y de su secreto. La instalación sigue siendo la autoridad de sus perfiles. El servicio de sincronización sólo requiere gestionar instalaciones y cuotas.
