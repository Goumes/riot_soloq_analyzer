# Presupuesto medido de la copia local v3

El [run 47794529826](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47794529826) ejecutó el servicio local con SQLite en Windows Server 2025 x64 (10.0.26100, AMD EPYC 7763, Node 22.23.5). El informe contiene el SHA de la combinación de la PR, `28bb7787a574976315022e513da679f6bccbc27e`. El código fuente del ensayo corresponde a `a264a53d47e6910ba25b5ce8f899f03efb60b9f2`. La réplica WSL2 x64 (6.18.58.1, Node 22.23.4) usó el mismo script antes de confirmarlo en Git, con el servicio de `9531260ae541f44b2457e433f647e88295f2f7a0`. Ambos entornos coincidieron en respuestas, bytes, invocaciones y estado persistido. [Informe sintético Windows](v3-budget-windows-x64.json).

| Escenario Windows | HTTP | Bytes del documento | Preparadas | Lotes / sentencias | RSS pico (MiB) | SQLite (bytes) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Exportar 1500 partidas | 200 | 11 752 466 | 1514 | 1 / 1500 | 217 | 24 948 736 |
| Restaurar 1500 en base vacía | 200 | 11 752 424 | 3018 | 1 / 3009 | 259 | 25 092 096 |
| Exportar 1501 | 413 | — | 4 | 0 / 0 | 81 | 24 965 120 |
| Restaurar 1501 | 400 | 9 791 191 | 2 | 0 / 0 | 142 | 24 965 120 |
| Incorporar carga multibyte en el flujo de ingesta | 200 | 26 286 976 | 66 | 1 / 58 | 362 | 52 772 864 |
| Exportar por encima de 25 MiB | 413 | — | 15 | 1 / 1 | 174 | 52 772 864 |
| Exportar por encima de 5000 sentencias estimadas | 413 | — | 15 | 1 / 1 | 106 | 2 494 464 |
| Restaurar por encima de 5000 sentencias | 400 | 1 479 375 | 5015 | 0 / 0 | 106 | 2 494 464 |

Cada fila mide una llamada HTTP. El sembrado de 1500 partidas usó siete (seis lotes de 250 y los metadatos), con siete lotes SQL y 3040 sentencias. Las operaciones preparadas y las sentencias entregadas a un lote se contabilizan por separado. El lote de exportación lee detalles. La memoria corresponde al proceso Node que aloja el servicio y el cliente de loopback por fase. En WSL2, los picos de exportación y restauración a 1500 fueron 304 y 285 MiB. Esta muestra usa marcadores sintéticos compactos, dos anotaciones y rango. La medición de la aplicación con WebView2 y datos mixtos corresponde a la tarea 2.2.

La huella de los bytes enviados en la restauración coincidió con la del documento exportado sin su fecha. Tras restaurar, se verificaron los recuentos de partidas y anotaciones. Elevar el número de partidas de 1500 a 1501 añadió 16 384 bytes en SQLite. Tras corregir una partida ya existente, permanecieron 1501 bloques vivos (11 718 315 bytes) entre 1502 bloques almacenados (11 726 122 bytes). Los 7807 bytes obsoletos siguieron disponibles. La comparación incluye referencias de partidas, instantáneas y fuentes de herramientas. Conservar SQLite y las copias previas permite recuperar los bloques todavía referenciados. Una retirada posterior requiere comprobar todas las referencias en una misma transacción y verificar una copia restaurable antes de modificar el almacén.

Los tres límites de v3 siguen siendo 1500 partidas, 25 MiB y 5000 sentencias. Para el prototipo segmentado se parte de hasta 250 partidas y 4 MiB por segmento, con comprobación del tamaño y escrituras antes de aplicar cada segmento. El límite de 4 MiB deja margen sobre los aproximadamente 2 MiB de datos por cada 250 partidas compactas de la muestra. Medir cronologías densas, chat y el tamaño de un registro individual antes de fijar el presupuesto publicado del formato segmentado. Separar la persistencia temporal de la publicación para conservar el perfil ante fallos.
