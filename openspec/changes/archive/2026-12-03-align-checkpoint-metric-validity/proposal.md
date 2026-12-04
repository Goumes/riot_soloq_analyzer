# Proposal

## Why

Evolución y los agregados del Coach pueden dar resultados distintos para un mismo punto temporal de carril. Una muestra de oro con desfase de 16 segundos queda ausente de Evolución, pero puede incrementar la muestra del Coach y alimentar su comparación.

## What Changes

- Aplicar la misma elegibilidad temporal de los indicadores de oro, CS y experiencia a 10 y 14 minutos en los análisis de Evolución y en los agregados del Coach.
- Conservar la precisión de las diferencias con signo, los ceros observados y las muestras fechadas que se consultan en el detalle.
- Usar una regresión con evidencia sintética para comprobar la coherencia entre consumidores.

## Capabilities

### New Capabilities

### Modified Capabilities

- `openspec/specs/competitive-analytics/spec.md` extiende el requisito de los indicadores temporales a los agregados y las comparaciones de cohortes del Coach.

## Impact

Cambia la admisión de valores en los agregados del paquete de contexto, la comparación de progreso general y la herramienta `compare_recent_matches`. Una observación previamente aceptada puede pasar a ausente y reducir el tamaño de muestra.

### Dependencies

- `bootstrap-spec-driven-development` establece el flujo de validación.
- `audit-existing-architecture` establece la especificación inicial y registra el hallazgo en `docs/audit/analytics.md`.
