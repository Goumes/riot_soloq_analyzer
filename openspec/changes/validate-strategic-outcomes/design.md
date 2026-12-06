# Design

## Context

La integración continua y el archivo de cambios comprueban entregas individuales. La visión exige verificar el efecto agregado en recorridos, datos y resultados para el jugador.

## Goals / Non-Goals

La entrega se limita a los recorridos y requisitos de esta propuesta. Se conservan los contratos vigentes y el núcleo TypeScript acordado en el ADR 0002.

## Decisions

Fijar tareas y presupuestos antes de medir. Usar `937e895` como referencia web histórica y `v1.9.0` (`8ef2634`) para los recorridos Windows comparables. Emitir un dictamen por hito con el SHA candidato y mantener abierto el cierre de la visión mientras falten criterios imprescindibles. Reutilizar pruebas, líneas base y la matriz de visión, y agregar evaluaciones en los ámbitos que aún carezcan de evidencia. Usar revisores que no hayan implementado los recorridos que evalúan.

## Risks / Trade-offs

Medir recorridos integrados y escalas 100/1.000/10.000/100.000 mediante datos identificados y resultados por fase. Verificar p95, CPU, RAM pico, bytes, red, arranque y uso del Coach cuando corresponda. Si el destino rechaza una escala, registrar el límite medido. Comparar utilidad del Coach y tareas de UX con fixtures y jugadores que participen voluntariamente.
