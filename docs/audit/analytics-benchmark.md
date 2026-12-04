# Línea base del motor TypeScript

Ejecuta `npm run --silent benchmark:analytics` dos veces desde la raíz. El comando usa la fixture sintética de Match-V5, construye historiales de 20 y 200 partidas y omite la cronología de una de cada cuatro. Genera un paquete para las diez partidas más recientes de cada historial. El almacenamiento se simula en memoria. Cada etapa tiene tres calentamientos y 21 repeticiones. La huella SHA-256 exige resultados iguales entre repeticiones y puede compararse entre ejecuciones. En el paquete se fija únicamente la fecha de generación para calcular la huella y medir la serialización.

## Resultados locales

Mediciones del 3 de diciembre de 2026 con Node 22.23.4, Linux x64 y AMD Ryzen 7 5700X3D, con 16 hilos disponibles. La memoria refleja el cambio mediano del heap de V8 antes y después de cada operación. La recolección de basura puede dar una diferencia negativa.

| Historial | Etapa | Mediana A/B (ms) | p95 A/B (ms) | Cambio mediano de heap A/B (MiB) |
|---:|---|---:|---:|---:|
| 20 | Normalizar Match-V5 y validar | 20,741 / 21,366 | 26,750 / 24,406 | −0,122 / −0,092 |
| 20 | Agregar cohortes | 0,180 / 0,210 | 0,283 / 0,317 | 0,105 / 0,105 |
| 20 | Preparar el paquete del coach | 1,120 / 1,145 | 1,213 / 1,331 | 0,470 / 0,470 |
| 20 | Serializar a JSON | 0,756 / 0,772 | 0,830 / 0,848 | 0,340 / 0,340 |
| 200 | Normalizar Match-V5 y validar | 183,296 / 187,092 | 189,808 / 214,373 | −1,103 / −1,112 |
| 200 | Agregar cohortes | 0,687 / 0,600 | 0,963 / 0,812 | 0,611 / 0,611 |
| 200 | Preparar el paquete del coach | 1,270 / 1,335 | 1,933 / 1,880 | 0,471 / 0,479 |
| 200 | Serializar a JSON | 0,785 / 0,759 | 1,157 / 1,166 | 0,340 / 0,340 |

Las dos ejecuciones produjeron las mismas huellas por etapa. La exportación manual del coach ocupa 170.693 bytes en ambos tamaños porque usa las mismas diez partidas seleccionadas y diez de referencia. En esta carga sintética, la normalización concentra el tiempo. Para comparar con otro motor, usa los mismos historiales, incluye el coste de cruzar la frontera de ejecución y declara el entorno. D1, la red, el chat integrado, cronologías más densas y memoria pico quedan fuera de estas mediciones.
