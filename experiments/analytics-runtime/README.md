# Prototipo de la diferencia de oro al minuto 10

El experimento compara el agregado `gold_delta_at_10` de `cohortStats` con una variante TypeScript limitada a esa métrica y dos compilaciones del mismo núcleo Rust. Los cuatro caminos reciben los mismos historiales sintéticos de `MatchSummary`. El oráculo y la versión de una sola métrica ejecutan la elegibilidad y fiabilidad de producción. Las dos variantes Rust reutilizan esas reglas en TypeScript al proyectar las filas y calculan el agregado en Rust.

## Reproducción

Desde la raíz, con Node.js 22.20 o posterior, `rustc` y el objetivo `wasm32-unknown-unknown` instalados. Las compilaciones y los resultados se escriben en un directorio temporal.

```bash
set -e
runtime_tmp=$(mktemp -d /tmp/soloq-analytics-runtime.XXXXXX)
rustc --edition 2021 -D warnings -O -C strip=symbols \
  experiments/analytics-runtime/native.rs -o "$runtime_tmp/kernel-native"
rustc --edition 2021 -D warnings -O -C strip=symbols \
  --crate-type=cdylib --target wasm32-unknown-unknown \
  experiments/analytics-runtime/wasm.rs -o "$runtime_tmp/kernel.wasm"
for run in a b; do
  node --disable-warning=ExperimentalWarning --experimental-transform-types \
    experiments/analytics-runtime/benchmark.mjs \
    "$runtime_tmp/kernel-native" "$runtime_tmp/kernel.wasm" > "$runtime_tmp/results-$run.json"
done
printf '%s\n' "$runtime_tmp"
```

El lanzador compara exactamente las cinco estadísticas con el oráculo en cada calentamiento y repetición. Verifica cronologías ausentes, no fiables y antiguas, datos ausentes, los límites −15/+15 y −16/+16, deltas negativos y cero observado. La elegibilidad compartida filtra cola, fecha y calidad antes de enviar filas a Rust. El JSON emite la huella SHA-256 de las cinco estadísticas de cada historial. La comparación de latencias usa diez calentamientos y 21 repeticiones por variante, con rotación del orden en cada ronda.

## Fronteras medidas

| Campo | Operación |
|---|---|
| `tsCohort` | `cohortStats` de producción, con el resto de las salidas de cohorte. |
| `tsSingleMetric` | Elegibilidad, fiabilidad y agregado de una sola métrica en TypeScript. |
| `wasmEndToEnd` | Elegibilidad, fiabilidad, proyección, copia a la memoria lineal, llamada y lectura del resultado. |
| `wasmPreloaded` | Llamada al núcleo con entrada precargada y lectura del resultado. |
| `nativeEndToEnd` | Elegibilidad, fiabilidad y proyección, ida y vuelta por tuberías al proceso persistente, decodificación y cálculo. |
| `nativePreprojected` | Operación nativa con entrada ya proyectada. La latencia exterior al núcleo incluye la transferencia por tuberías, la codificación de respuesta, la decodificación y la planificación de ambos procesos. |

Cada fila ocupa dos valores `f64` para el desfase en segundos y la diferencia de oro. `NaN` representa ausencia en la frontera, que TypeScript convierte en `null` al leer la salida. Los resultados ocupan cinco `f64` en orden `n`, media, mediana, p25 y p75. Las tuberías usan little endian. Cada solicitud tiene longitud fija para el proceso y obtiene 48 bytes, incluidos ocho bytes con el tiempo del núcleo en nanosegundos. Para WASM el host reserva las celdas mediante `allocate`, invoca `summarize` y libera las reservas mediante `release`.

El JSON incluye arranque del proceso hasta su señal de disponibilidad, compilación del módulo e instanciación con las reservas de entrada y salida. Las latencias de la tabla anterior corresponden a operaciones posteriores al arranque. `v8HeapDeltaBytes` mide el cambio del heap de JavaScript por llamada y puede bajar tras la recolección. `wasmLinearMemoryBytes` mide memoria lineal retenida de la instancia y `nativePeakRssKiB` lee el pico del proceso hijo en Linux. Cada valor tiene un perímetro de memoria diferente.

## Prueba de compatibilidad con Workers

Con las dependencias de `web` instaladas, ejecuta `node experiments/analytics-runtime/worker-smoke.mjs`. La prueba compila el módulo, arranca Miniflare en loopback con un puerto efímero y comprueba dos solicitudes sintéticas. La comparación cuantitativa y sus límites están en el [ADR 0002](../../docs/adr/0002-evaluar-nucleo-analitico-rust.md).
