---
name: validar-metrica-competitiva
description: Diseña o revisa métricas competitivas, comparaciones de jugadores y evidencia numérica para Evolución y el Coach de SoloQ Lab.
---

# Validar una métrica competitiva

Identifica la métrica, población, fuente y consumidor. Lee su capacidad OpenSpec y ubica la definición en `web/lib/domain/`.

1. Define numerador, denominador, unidad, sentido, granularidad, ventana y condiciones de cobertura. Para cronologías de Riot distingue la tolerancia de visualización de la elegibilidad de un dato agregado.
2. Prueba con fixtures que separen un cero válido de un dato ausente. Incluye límites de tiempo, duraciones cortas y valores con unidades incompatibles. Compara los consumidores de la misma métrica con la misma entrada. Declara cuántas muestras aportan un valor y cuántas se excluyen.
3. Fija filtros de cola, rol, parche o periodo antes de comparar cohortes. Si la conclusión es inferencial, declara la incertidumbre, los posibles factores de confusión y el método. En una comparación descriptiva, limita el resultado a la muestra observada.

Entrega la definición enlazada al requisito, los fixtures reproducibles, los resultados y las condiciones en que el consumidor debe mostrar evidencia insuficiente.
