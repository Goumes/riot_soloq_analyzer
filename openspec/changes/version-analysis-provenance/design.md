# Design

## Context

El pipeline conserva cobertura y progreso de actualización. Las versiones de contratos y de instantáneas no bastan para identificar qué definición de métrica produjo un resultado histórico ni medir su obsolescencia.

## Goals / Non-Goals

La entrega se limita a los recorridos y requisitos de esta propuesta. Se conservan los contratos vigentes y el núcleo TypeScript acordado en el ADR 0002.

## Decisions

Versionar normalizador y catálogo en un primer conjunto de resultados consumido por Evolución y Coach. Derivar la clave de cálculo de sus fuentes y definiciones. Conservar instantáneas de turnos y la lectura de copias anteriores con versión desconocida explícita.

## Risks / Trade-offs

Registrar contadores agregados en el proceso local de resolución, cobertura, reintentos e invalidaciones. Probar que una lectura con las mismas fuentes reutiliza el resultado y que una actualización solo invalida dependencias afectadas. Coordinar esquema de intercambio con el responsable de las copias.
