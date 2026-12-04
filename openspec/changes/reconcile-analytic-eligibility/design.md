# Design

## Context

Una muestra de oro a 15:16 puede entrar en el Coach como dato de minuto 15 y una cronología no reconciliada puede ofrecer candidatos de revisión. Ambas discrepancias afectan la interpretación del jugador.

## Goals / Non-Goals

La entrega se limita a los recorridos y requisitos de esta propuesta. Se conservan los contratos vigentes y el núcleo TypeScript acordado en el ADR 0002.

## Decisions

Compartir las reglas del catálogo y la validez de cronología al agregar. Extender el criterio temporal a los puntos publicados con el mismo límite de ±15 s. Conservar el historial tal como se observó y aplicar la regla al consumirlo, incluso al leer una copia previa.

## Risks / Trade-offs

Inventariar claves que el Coach publica y variantes de extracción. Comprobar el resultado observable en el detalle y en los caminos de contexto dirigido y comparación.
