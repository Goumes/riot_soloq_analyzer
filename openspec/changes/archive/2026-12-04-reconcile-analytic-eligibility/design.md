# Design

## Context

Una muestra de oro a 15:16 puede entrar en el Coach como dato de minuto 15 y una cronología no reconciliada puede ofrecer candidatos de revisión. Ambas discrepancias afectan la interpretación del jugador.

## Goals / Non-Goals

La entrega se limita a los recorridos y requisitos de esta propuesta. Se conservan los contratos vigentes y el núcleo TypeScript acordado en el ADR 0002.

## Decisions

Compartir las reglas del catálogo y la validez de cronología al agregar. Extender el criterio temporal a los puntos publicados con el mismo límite de ±15 s. Conservar el historial tal como se observó y aplicar la regla al consumirlo, incluso al leer una copia previa.

Los puntos fuera del catálogo visible usan la misma tolerancia que los de Evolución. La proyección del Coach conserva offsets y unidades, y publica como ausentes las medidas que no superan el filtro. Los recuentos de visión y guardianes conservan su unidad original. El signo de un diferencial no determina su elegibilidad.

La importación v3 reconcilia bajas, muertes y asistencias del jugador con los eventos y comprueba la cobertura temporal y los indicadores de calidad disponibles. El detalle y el Coach vuelven a aplicar la regla para excluir candidatos ya guardados cuando el marcador discrepa. Se conservan el marcador, los eventos originales y sus referencias históricas. Los agregados de historiales ya persistidos se apoyan en la calidad del resumen. Una importación o actualización vuelve a calcular ese resumen a partir de la evidencia disponible.

## Risks / Trade-offs

Inventariar claves que el Coach publica y variantes de extracción. Comprobar el resultado observable en el detalle y en los caminos de contexto dirigido y comparación.
