# Design

## Context

El detalle actual registra secuencias y proximidad a eventos. Falta comparar oportunidades observables y localizar patrones recurrentes sin atribuir decisiones ni simular trayectorias.

## Goals / Non-Goals

La entrega se limita a los recorridos y requisitos de esta propuesta. Se conservan los contratos vigentes y el núcleo TypeScript acordado en el ADR 0002.

## Decisions

Entregar primero una oportunidad con su denominador y evidencia resoluble. Introducir la distribución espacial en un incremento posterior. Evaluar otras métricas según aporten una decisión distinta al jugador. El dominio y sus fixtures pueden avanzar antes de la integración con la vista de `redesign-frontend`.

Empezar por una familia de oportunidades. Fijar ancla, duración, condición inicial y desempate antes de revisar el resultado. Contar oportunidades solapadas una vez y comparar ventanas con filtros iguales de cola, rol, campeón y parche. Mostrar diferencias según fase, matchup, composición, rango o duración solo con cobertura comprobable.

## Risks / Trade-offs

El mapa usa marcadores con coordenadas de Riot y tabla equivalente. Medir cobertura antes de estimar tasas por zona. Diferir atribución táctica, posición continua y predicción hasta disponer de una observación que las sustente.
