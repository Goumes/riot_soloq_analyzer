# Validación de superficies en GitHub Actions

La matriz usa una PR de prueba contra `develop`. Los cambios sintéticos que provocan un fallo o una cancelación se retiran antes de integrar la evidencia. La aceptación exige los checks `soloq-ci` y `specs` sobre el SHA correspondiente a cada caso.

| Superficie o condición | SHA | Resultado |
|---|---|---|
| Markdown de OpenSpec | `b82b1a61aa96cf1b6be5b9c5eeaa929f53828c69` | `check` y `coach-bridge` omitidos. `soloq-ci` y `specs` aprobados. [Web](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47667903844) · [OpenSpec](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47667903838). |
| Prueba Python | `be4ce31048a0c12b7ebe0e855af571ca2fc1c0f1` | `coach-bridge` y `soloq-ci` aprobados. `check` omitido. [Run](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47667988841). |
| Servicio y contratos compartidos | `0624248fc8bee80c39e270fd2935f2fc696121d3` | Producto, puente, `soloq-ci` y `specs` aprobados para la PR #12. [Web](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47666084985) · [OpenSpec](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47666084960). |
| Ejecución manual sin SHA base | `b82b1a61aa96cf1b6be5b9c5eeaa929f53828c69` | El mismo cambio Markdown ejecutó producto y puente. Pasaron presupuestos sintéticos, build, ensayo de Worker en seco, E2E y `soloq-ci`. [Run](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47667907641). |
| Fallo del job aplicable | `d5d100336ae8c054703581a2136ed1f050e663b8` | Fallaron `coach-bridge` y `soloq-ci`. Producto omitido. [Run](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47668072783). |
| Revisión sustituida durante la ejecución | `afee8e5ce10231fda1cf68ed69ef28dfd12c3279` → `471fbde3183ac165a35445ff50ec9176eefe8075` | Se canceló el puente del SHA anterior y su `soloq-ci` falló. El reemplazo retiró la prueba temporal y pasó `soloq-ci` con ambas omisiones previstas. [Cancelación](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47668156003) · [Reemplazo](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47668211381). |

Las duraciones miden los jobs de los runners Ubuntu de GitHub, después de la cola. En el caso Markdown, `classify` duró 9 s y `soloq-ci` 4 s. El caso Python ejecutó el puente durante 23 s. El despacho sin base ejecutó producto durante 134 s y puente durante 21 s. La revisión de contratos compartidos ejecutó producto durante 167 s y puente durante 9 s. El despacho instaló desde el checkout del runner mediante las cachés npm y pip del workflow. El ensayo del Worker y los E2E compartieron una build.
