# Design

## Context

El jugador puede guardar objetivos y revisar métricas. Falta una evaluación reproducible que muestre si una prioridad sigue siendo pertinente después de varias sesiones comparables.

## Goals / Non-Goals

La entrega se limita a los recorridos y requisitos de esta propuesta. Se conservan los contratos vigentes y el núcleo TypeScript acordado en el ADR 0002.

## Decisions

Comenzar con una métrica del catálogo vigente. Evaluar CS/min solo si encaja con el objetivo. Registrar unidad, exposición, dirección, umbral acordado con el jugador y versión antes de abrir resultados. Compartir la evaluación entre las tres vistas y conservar la referencia histórica tras corregir una fuente. Usar línea base fija y dos ventanas posteriores disjuntas; documentar efecto de parches, campeón, dependencia entre sesiones y regresión a la media. Reutilizar el intervalo de farmeo solo cuando su protocolo y supuestos apliquen.

## Risks / Trade-offs

Calificar cambio sostenido únicamente cuando ambas ventanas respaldan el umbral práctico bajo el protocolo aplicable. Usar la confirmación de `redesign-ai-coaching` para mutaciones. El Coach cita revisiones con versión y evita repetir ejercicios sin una razón observable.
