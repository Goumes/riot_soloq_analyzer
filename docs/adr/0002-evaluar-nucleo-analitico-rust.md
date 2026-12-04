# ADR 0002 · Evaluar un núcleo analítico en Rust

Estado aceptado. Mantener TypeScript para el cálculo que sirve el producto y aplazar `migrate-analytics-engine`.

## Alcance

El experimento compara el agregado del diferencial de oro a los 10 minutos en TypeScript, Rust nativo y Rust compilado a WebAssembly. Mide tamaño de muestra, media, mediana y cuartiles. Usa `cohortStats` como referencia de paridad y una versión TypeScript de una sola métrica como referencia de rendimiento. La proyección compartida aplica la elegibilidad de las partidas y la fiabilidad de la cronología. La validez a ±15 s y el agregado se calculan en cada runtime. [Protocolo reproducible](../../experiments/analytics-runtime/README.md).

## Resultados

Dos ejecuciones locales el 4 de diciembre de 2026 con Node 22.23.4, rustc 1.100.1, Linux x64 y AMD Ryzen 7 5700X3D. Cada tamaño y variante tuvo 10 calentamientos y 21 repeticiones. Coincidieron los 14 casos de contrato y las cuatro huellas de resultados. La tabla da mediana y p95 en milisegundos para las ejecuciones A y B. WASM incluye proyección, copia, cálculo y lectura. Nativo incluye proyección, intercambio binario con un proceso residente y cálculo.

| Partidas | TypeScript, mediana A/B y p95 A/B | WebAssembly, mediana A/B y p95 A/B | Nativo, mediana A/B y p95 A/B |
|---:|---|---|---|
| 100 | 0,035/0,037 · 0,054/0,052 | 0,036/0,038 · 0,056/0,082 | 0,143/0,142 · 0,536/0,229 |
| 1.000 | 0,164/0,166 · 0,243/0,258 | 0,108/0,106 · 0,157/0,131 | 0,248/0,245 · 0,366/0,553 |
| 10.000 | 2,463/2,464 · 3,522/3,546 | 1,650/1,530 · 2,220/2,606 | 1,703/1,614 · 2,432/2,280 |
| 100.000 | 44,941/42,957 · 48,020/48,346 | 29,981/29,863 · 35,072/32,770 | 31,568/30,821 · 38,770/34,936 |

A 100.000 partidas el cálculo con datos ya cargados en WASM tarda 1,66–1,68 ms de mediana. En nativo el cálculo tarda 1,16–1,19 ms y el intercambio con entrada preparada añade 0,43–0,44 ms de mediana. La proyección y el resto del trabajo en el host concentran el tiempo de ambas rutas completas. El módulo mide 27.516 bytes y el ejecutable Linux 358.824 bytes. Compilar el módulo medido en Node ocupa 17,8–20,9 ms y crear la instancia con los búferes del mayor tamaño 0,77–1,04 ms. Lanzar el proceso y recibir su señal inicial ocupa 1,88–4,34 ms en el conjunto de tamaños. Estos tiempos de arranque se miden por separado.

A 100.000 partidas se transfieren 1.514.320 bytes de entrada y se retienen 4.849.664 bytes de memoria lineal WASM. El pico RSS del subproceso nativo es de 5.524–5.580 KiB. La memoria lineal y el RSS parcial son medidas distintas. El protocolo registra también la variación del heap de V8, que puede ser negativa por la recolección de basura. Un módulo en el Worker comparte el presupuesto de memoria con TypeScript.

## Alternativas

| Alternativa | Coste de integración y operación |
|---|---|
| Backend principalmente Rust | Requiere portar y verificar el servicio, incluida la sesión privada, el aislamiento de perfiles y la persistencia. El proceso nativo mide el cálculo local. En Workers, la ruta Rust documentada también compila a WebAssembly. [Rust en Workers](https://developers.cloudflare.com/workers/languages/rust/) |
| Rust/Python | El puente Python podría lanzar el binario local. El coste medido por tuberías aproxima el cruce entre procesos. La integración con el puente y el empaquetado por plataforma requerirían pruebas propias. |
| TypeScript con núcleo Rust opcional | Conserva los contratos del Worker y D1. Adoptar el núcleo añadiría un paso de compilación con objetivo WASM, una interfaz binaria y pruebas de paridad. Workers carga módulos WebAssembly precompilados y los 128 MB del aislado incluyen la memoria lineal. [WebAssembly en Workers](https://developers.cloudflare.com/workers/runtime-apis/webassembly/) · [Límites de Workers](https://developers.cloudflare.com/workers/platform/limits/#memory) |

Miniflare ejecutó el módulo precompilado con la fecha de compatibilidad de la aplicación. Verificó en dos peticiones la inclusión de ±15 s, el cero observado, la exclusión a ±16 s y la respuesta vacía. La prueba local verifica la carga del módulo y su ABI. El coste de la aplicación en el servicio desplegado queda fuera. [Prueba del Worker](../../experiments/analytics-runtime/worker-smoke.mjs).

## Decisión y reversión

La mejora aparece al escalar el agregado aislado. En la línea base del recorrido actual con 200 partidas, todos los agregados ocupan 0,60–0,69 ms de mediana y la normalización ocupa 183–187 ms. El siguiente trabajo de rendimiento debe partir del coste de ese recorrido y de los tamaños de historial que realmente procesa. Esta prueba sintética mide una métrica y omite ingestión, persistencia, red, carga concurrente y CPU del Worker desplegado. [Línea base TypeScript](../audit/analytics-benchmark.md).

Reabrir la adopción para una frontera concreta cuando dos mediciones reproducibles con una carga representativa del recorrido muestren una reducción de al menos el 20 % del p95 de ese recorrido, incluyendo el coste de preparar y transferir datos. Exigir paridad de contratos y comprobar arranque, concurrencia, memoria pico y presupuesto de CPU en el destino. Un piloto posterior conservará la ruta TypeScript seleccionable para volver a ella ante divergencias, regresión del p95 o presión de recursos. El experimento actual se ejecuta por separado del producto y se puede retirar sin migrar datos.
