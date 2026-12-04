# Design

## Context

El jugador puede guardar objetivos y revisar métricas. Falta una evaluación reproducible que muestre si una prioridad sigue siendo pertinente después de varias sesiones comparables.

## Goals / Non-Goals

La entrega se limita a los recorridos y requisitos de esta propuesta. Se conservan los contratos vigentes y el núcleo TypeScript acordado en el ADR 0002.

## Decisions

Tomar una métrica cuya unidad, exposición y utilidad de entrenamiento estén acordadas. Usar línea base fija y dos ventanas posteriores disjuntas; documentar efecto de parches, campeón, dependencia entre sesiones y regresión a la media. Reutilizar el intervalo de farmeo solo cuando su protocolo y supuestos apliquen.

## Risks / Trade-offs

Calificar cambio sostenido únicamente cuando ambas ventanas respaldan el umbral práctico bajo el protocolo aplicable. Usar la confirmación de `redesign-ai-coaching` para mutaciones. El Coach cita revisiones con versión y evita repetir ejercicios sin una razón observable.
