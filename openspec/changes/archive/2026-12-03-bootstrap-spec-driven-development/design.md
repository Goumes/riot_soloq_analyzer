## Context

El árbol web y el puente Python tienen suites separadas. El trabajo inicial debe distinguir lo ya respaldado por fixtures de los defectos y servicios pendientes.

## Goals / Non-Goals

- Instalar desde npm, vincular escenarios con pruebas y ejecutar validación estricta en GitHub.
- Mantener los cambios de producto y la evaluación de Rust en sus propias propuestas.

## Decisions

- Usar el esquema estándar `spec-driven` y el perfil Core. El router proporciona instrucciones oficiales para la verificación opcional.
- Generar las skills oficiales con la CLI e instalar las propias desde `skills/`. Las copias descubiertas por Codex son regenerables.
- Usar la validación oficial de los archivos y los checks funcionales existentes. Detallar límites externos y medición en la auditoría y en la guía del flujo.

## Risks / Trade-offs

- Las skills requieren un árbol que permita escribir en `.agents/`. La validación CLI funciona sin instalarlas.
- Una estructura válida no demuestra que el producto cumpla el escenario. El revisor necesita la evidencia de pruebas y el diff integrado.
