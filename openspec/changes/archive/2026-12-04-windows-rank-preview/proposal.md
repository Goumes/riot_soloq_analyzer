## Why

El primer punto de control de SoloQ Lab como aplicación de escritorio debe permitir comprobar en Windows x64 el historial de rango y LP, desde el ejecutable descargado hasta la evidencia del gráfico.

## What Changes

- Abrir directamente un perfil sintético reproducible con partidas y observaciones de LP, incluido 0 LP y un hueco de cobertura.
- Compartir el cálculo y la vista de rango con la web. Incluir pruebas del cálculo y de la separación visual de los tramos.
- Generar un ejecutable de prueba en GitHub Actions, comprobar su arranque y vincular el artefacto a su commit. Al llegar al punto de control, esperar validación antes de migrar otras funciones.

### Dependencies

- Reutiliza [ranked-progression](../../../specs/ranked-progression/spec.md). `extend-ranked-history` conserva su alcance futuro.
- Aporta evidencia de un solo recorrido a `evaluate-tauri-desktop`. La decisión general y el manejo de perfiles reales dependen de la evaluación y de `harden-security`.

## Capabilities

### New Capabilities

- `windows-rank-preview`: Demostración local de rango y LP y distribución temporal trazable en Windows x64.

### Modified Capabilities

## Impact

Añade una entrada local al frontend React, un host de escritorio limitado y un workflow de prueba. El cálculo sigue en TypeScript según el ADR 0002.
