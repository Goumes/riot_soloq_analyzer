# performance-budgets Specification

## Purpose

Mantener observables los recursos necesarios para abrir, actualizar y respaldar un entrenamiento, y detectar regresiones con cargas reproducibles.

## Requirements

### Requirement: Presupuestos medidos con cargas reproducibles

El proyecto SHALL mantener cargas versionadas y presupuestos medidos para operaciones representativas. Una optimización SHALL preservar los resultados observables de esas operaciones.

#### Scenario: Detección de una regresión sobre la misma carga

- **WHEN** se ejecuta una operación contra la carga de referencia en las condiciones registradas y supera su presupuesto definido
- **THEN** la verificación identifica la operación, la medida observada y el presupuesto superado

#### Scenario: Comparación antes y después de una optimización

- **WHEN** se ejecutan las versiones de referencia y optimizada sobre el mismo historial sintético
- **THEN** se puede comparar la medida atribuible al cambio y coinciden los resultados funcionales que consume el producto
