# Rendimiento de los recorridos de análisis

## Carga de referencia

Desde la raíz, ejecuta `npm run --silent benchmark:analytics -- --check` y `npm run --silent benchmark:analytics -- --storage --check`. Se reutilizan los historiales sintéticos de 20 y 200 partidas y la referencia TypeScript. Una de cada cuatro partidas carece de cronología. El modo de almacenamiento usa SQLite en memoria con las migraciones reales y el adaptador de bloques D1, además de un contexto y una observación de rango. [Línea base analítica](analytics-benchmark.md).

La ingesta se mide por separado al normalizar datos de Match-V5 y al analizar y guardar una copia sobre un perfil existente. El arranque mide el armado y la serialización de la respuesta del servidor. La copia mide la ruta de exportación, incluida la comprobación de que el documento puede restaurarse. Los tiempos se toman en el proceso Node con los módulos cargados y la base preparada. La primera llamada por operación precede a tres calentamientos y 21 repeticiones. La red de Riot, la latencia remota de D1, el arranque en frío de Workers y el renderizado del navegador quedan fuera de la carga.

## Comparación

Node 22.23.4, Linux x64, AMD Ryzen 7 5700X3D. Tiempos en milisegundos. La primera llamada corresponde a la segunda ejecución de cada versión. Mediana y p95 muestran los extremos de dos ejecuciones.

| Partidas | Operación | Primera antes → después | Mediana antes → después | p95 antes → después |
|---:|---|---:|---:|---:|
| 20 | Arranque | 4,93 → 5,00 | 1,59–1,62 → 1,53–1,77 | 2,03–2,26 → 2,44–2,56 |
| 20 | Normalización de Riot | 24,51 → 24,29 | 20,40–21,99 → 17,76–18,14 | 25,04–28,60 → 24,82–26,12 |
| 20 | Reimportación | 24,08 → 15,25 | 17,45–18,84 → 14,63–14,74 | 18,07–21,08 → 17,15–18,28 |
| 20 | Exportación de copia | 37,29 → 35,65 | 14,39–14,50 → 11,53 | 17,24–22,50 → 14,65–16,73 |
| 200 | Arranque | 14,31 → 12,83 | 9,74–11,07 → 10,50–11,14 | 11,13–14,75 → 11,90–14,60 |
| 200 | Normalización de Riot | 188,19 → 167,96 | 185,24–185,80 → 154,71–164,13 | 201,31–201,88 → 161,12–170,15 |
| 200 | Reimportación | 178,37 → 146,63 | 162,61–182,17 → 140,21–142,66 | 173,52–192,49 → 148,52–153,02 |
| 200 | Exportación de copia | 182,21 → 114,58 | 126,33–133,31 → 103,21–103,31 | 145,43–162,16 → 117,51–127,93 |
| 200 | Agregación de cohortes | 1,17 → 1,07 | 0,62–0,65 → 0,62–0,69 | 0,90–1,08 → 1,17–1,18 |
| 200 | Preparación del paquete | 1,98 → 1,66 | 1,17–1,18 → 1,21–1,22 | 1,39–1,65 → 1,55–1,98 |

El perfil de CPU local atribuyó 473 muestras propias a la construcción de fotogramas y 492 al recorrido de referencias. Se calcula la composición de los equipos una vez por cronología y se recorren los valores de cada fotograma en una pasada. La importación conserva la comprobación global de finitud y profundidad y evita recorrer de nuevo cada partida para comprobar los mismos valores. La validación de referencias conserva sus comprobaciones con menos asignaciones intermedias.

Coincidieron las huellas SHA-256 de normalización, cohortes, paquete del coach, copia y resultado de reimportación para ambos tamaños. El benchmark también comprueba que la reimportación conserve el contenido restaurable. Los tamaños de arranque y copia se mantuvieron en 155.974/1.550.569 y 689.858/6.891.263 bytes respectivamente. El paquete ocupó 170.693 bytes en ambos tamaños.

## Presupuesto en CI

Se comprueban bytes sin comprimir para arranque, copia y paquete del coach, con aproximadamente un 10–12 % de margen sobre las mediciones. Los topes de arranque son 175.000 y 1.710.000 bytes. Los de copia son 760.000 y 7.600.000 bytes. El paquete admite hasta 190.000 bytes. Un exceso identifica operación, tamaño de historial, bytes observados y presupuesto. Las latencias y el cambio mediano del heap se registran para comparar ejecuciones bajo condiciones equivalentes. Los tiempos del runner compartido no fijan el resultado de CI.
