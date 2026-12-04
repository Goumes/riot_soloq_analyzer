# ADR 0001 · Adoptar OpenSpec para cambios del producto

Estado aceptado.

Las capacidades del producto se conservan en `openspec/specs/`. Se adopta OpenSpec 2.2.0 y el esquema estándar `spec-driven`. Los requisitos con escenarios se cambian por delta y se incorporan al archivar. Los contratos ejecutables describen los formatos de intercambio. Las decisiones y sus consecuencias técnicas viven en ADRs.

Una extensión de esquema solo se reconsiderará si un cambio repetido requiere un artefacto con dependencias que el esquema base y los checks de CI no puedan representar. Se conserva el formato y la validación oficiales para reducir coste de actualización y permitir usar Codex desde copias independientes. [CLI oficial de OpenSpec](https://github.com/Fission-AI/OpenSpec/blob/v2.2.0/docs-lab/reference/cli.md).
