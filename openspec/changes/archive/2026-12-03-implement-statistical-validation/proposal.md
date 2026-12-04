## Why

El cambio observado entre dos bloques de partidas describe sus resultados. Para interpretar cuánto puede variar una primera métrica entre períodos comparables, Evolución necesita una estimación con incertidumbre y criterios de elegibilidad explícitos.

## What Changes

- Añadir una estimación por sesiones para Súbditos por minuto en modo Mediana, con un intervalo condicional y los tamaños efectivos de ambos bloques.
- Compartir el resultado o el motivo de insuficiencia con el Coach al adjuntar la comparación.

## Capabilities

### New Capabilities

- `statistical-validation`.

## Impact

El dominio calcula una lectura complementaria para dos bloques disjuntos del jugador activo con partidas Solo/Dúo, rol, campeón y parche comparables. La verificación utiliza partidas sintéticas.

### Dependencies

- `define-domain-model`
- `align-checkpoint-metric-validity`
