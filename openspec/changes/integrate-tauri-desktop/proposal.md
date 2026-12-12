## Why

El ADR 0003 seleccionó Tauri para Windows. La compilación de verificación ya permite probar datos sintéticos, pero falta demostrar que una instalación privada puede sincronizar con Riot, consultar su historial sin red y usar el Coach con la cuenta de ChatGPT de cada persona.

## What Changes

- Cerrar la arquitectura de una aplicación instalada en Windows x64 para uso personal y un grupo privado de amigos. Conservar React, el dominio TypeScript y los contratos reutilizables.
- Elegir el runtime y el almacenamiento locales mediante pruebas comparables. Los datos del perfil se guardan en el PC y se pueden consultar, respaldar y recuperar sin depender de un despliegue en Cloudflare.
- Integrar Riot con credenciales autorizadas para el caso de uso privado y el Coach con la cuenta personal de ChatGPT. El primer recorrido conecta solo con esos proveedores. El producto web, el móvil, los perfiles alojados y los VOD y las herramientas que consulten terceros quedan fuera de esta etapa.
- Servir por el origen local los recursos públicos de Data Dragon que usa la revisión y conservar una caché acotada para reabrir sin red.
- Probar en Windows un instalador trazable bajo una cuenta estándar. Acreditar el recorrido real, el aislamiento, el rendimiento del producto y la recuperación del perfil tras una actualización fallida.

## Dependencies

- Completar `define-ai-development-workflow` antes de iniciar esta etapa.
- `evaluate-tauri-desktop` aporta la comparación y el [ADR 0003](../../../docs/adr/0003-escritorio-tauri.md).
- Reutilizar la evidencia local de `harden-security` para el aislamiento y el puente. Su ensayo alojado queda diferido fuera del recorrido de escritorio.
- La preparación general de CI de `streamline-desktop-delivery` puede avanzar en paralelo. Su puerta Windows y la entrega privada consumen este candidato; el instalador de prueba se verifica en este cambio.

## Capabilities

### New Capabilities

- [`desktop-execution`](specs/desktop-execution/spec.md) cubre el producto instalado, su operación local, la integración de los proveedores y la recuperación del perfil.

### Modified Capabilities

## Impact

Afecta al host Tauri, el servicio y almacén locales, y las entradas de [persistencia](../../specs/private-data-persistence/spec.md), [Riot](../../specs/riot-data-ingestion/spec.md) y [Coach](../../specs/coach-bridge/spec.md) que usa el escritorio. El cierre entrega una arquitectura documentada y un instalador de prueba. La automatización de builds, publicación y retención corresponde a CI/CD.
