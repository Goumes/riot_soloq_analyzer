# Design

## Context

El jugador puede guardar objetivos y revisar métricas. Falta una evaluación reproducible que muestre si una prioridad sigue siendo pertinente después de varias sesiones comparables.

## Goals / Non-Goals

La entrega se limita a los recorridos y requisitos de esta propuesta. Se conservan los contratos vigentes y el núcleo TypeScript acordado en el ADR 0002.

## Decisions

El 19 de diciembre de 2026 el responsable eligió «Muertes por partida» (`deaths`, sentido descendente). El umbral práctico es reducir al menos una muerte por partida de media en cada uno de dos bloques posteriores de diez partidas frente al mismo bloque inicial de diez. Con cobertura completa equivale a diez muertes menos en cada bloque. Conservar la precisión de las medias. Un descenso de 0,5 es observable y queda por debajo del umbral. Un bloque no puede compensar al otro.

Registrar unidad, exposición, dirección, umbral acordado con el jugador y versión antes de abrir resultados. Compartir la evaluación entre las tres vistas y conservar la referencia histórica tras corregir una fuente. Usar línea base fija y dos ventanas posteriores disjuntas; documentar efecto de parches, campeón, dependencia entre sesiones y regresión a la media. Reutilizar el intervalo de farmeo solo cuando su protocolo y supuestos apliquen.

## Risks / Trade-offs

Calificar cambio sostenido únicamente cuando ambas ventanas respaldan el umbral práctico bajo el protocolo aplicable. Usar la confirmación de `redesign-ai-coaching` para mutaciones. El Coach cita revisiones con versión y evita repetir ejercicios sin una razón observable.
