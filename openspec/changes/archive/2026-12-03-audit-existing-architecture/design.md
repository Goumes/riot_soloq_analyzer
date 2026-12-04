## Context

La aplicación vigente en el árbol de trabajo usa Worker, D1, React/TypeScript y un puente Python local. Hay trabajo preexistente sin commit.

## Goals / Non-Goals

- Registrar el estado de cada dominio con referencias y pruebas reproducibles.
- Mantener los defectos como observaciones y materializar las correcciones como cambios independientes.

## Decisions

- Repartir el análisis en datos, analítica y experiencia/coaching. Integrar en un índice y colocar los requisitos iniciales debajo de su capacidad.
- Comprobar con fixtures, SQLite, transporte simulado y navegador local. Identificar dónde falta evidencia de Riot, Cloudflare o ChatGPT reales.

## Risks / Trade-offs

- El árbol en transición puede diferir del último commit. El índice de auditoría declara la base examinada.
