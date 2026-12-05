## 1. Evaluación

- [x] 1.1 Acordar la matriz de recorridos, permisos mínimos, respaldo y métricas para web y escritorio.
- [ ] 1.2 Ejecutar las comprobaciones reproducibles y, si un criterio necesita un prototipo, medirlo con datos sintéticos y documentar el entorno.

## 2. Decisión

- [ ] 2.1 Publicar un ADR con decisión, resultados de la matriz, riesgos de distribución y condiciones de reevaluación.

## Evidencia y reanudación

- Base `f005065` en `experiment/evaluate-tauri-desktop`. `npm run build` compiló la web privada y `npm run build:rank-preview` compiló el piloto. `npm run test:rank-preview` pasó en Chromium con la build servida en loopback. La prueba cubre 0 LP, subida, bajada, el corte, el cambio de vista y ausencia de accesos a la API o a recursos externos.
- En Linux WSL2 x64 6.18.58.1, AMD Ryzen 7 5700X3D, Node 22.23.4 y Chromium 156.0.8078.4 sin interfaz, se hicieron 30 repeticiones del piloto web a 1080 × 850. La tabla conserva la metodología del guion en `c272807`. El guion actual registra la marca dentro de la página y mide el cambio de la curva con otro método.

| Medida del piloto web | p50 | p95 | p99 |
|---|---:|---:|---:|
| Nuevo proceso Chromium hasta gráfico visible, con caché del SO | 291 | 327 | 327 |
| Recarga en el mismo navegador hasta gráfico visible | 113 | 122 | 138 |
| Clic de Playwright hasta dos callbacks de animación tras detectar el botón pulsado | 79 | 89 | 104 |

La medida de interacción incluye la automatización y sirve como aproximación. La presentación del gráfico actualizado requiere instrumentación de cuadros en el recorrido comparativo.

- La evidencia nativa disponible es el arranque y la prueba funcional de WebView2 del candidato `195f33d`, más la valoración cualitativa de arranque y fluidez en Windows. Los tiempos de compilación de CI tienen su propia unidad de comparación. [Registro del piloto](../archive/2026-12-04-windows-rank-preview/tasks.md)
- La revisión de seguridad local pasó 24 pruebas web de identidad, respaldo y contratos, y 42 pruebas Python del puente. Quedan la matriz de aislamiento de extremo a extremo y la correlación e idempotencia concurrente del callback. [Tareas de seguridad](../harden-security/tasks.md)

## Windows y comparación de candidatos

- El run de `72f8d1f` compiló el binario, ejecutó la prueba funcional en WebView2 y produjo 30 muestras por candidato. El viewport CSS fue de 1080 × 850 en Chromium y 1028 × 749 en WebView2. El desajuste motivó igualar el tamaño y el DPR en el segundo ensayo. [Primer run Windows](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47425175057)
- El run de `1989fa3` pasó la prueba funcional y midió Chromium 156.0.8078.4 y Tauri 2.13.0 con WebView2 158.0.4370.45 en la misma VM Windows Server 2025 x64, Xeon Platinum 8573C con 4 CPU lógicas, 16 GiB de RAM, discos virtuales y plan de alto rendimiento. Se descartó un calentamiento por candidato, se alternaron 30 repeticiones por candidato y se comprobó el viewport CSS de 1028 × 749 con DPR 1 en cada muestra. Se verificaron los hashes del ZIP y del ejecutable, el commit y los percentiles a partir de las 60 muestras. [Run comparable](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47502945551) · [Muestras y entorno](evidence/windows-rank-1989fa3.json)

| Medida en Windows, ms | Chromium p50 / p95 / p99 | Tauri p50 / p95 / p99 |
|---|---:|---:|
| Nuevo proceso hasta gráfico disponible | 784 / 1144 / 1285 | 1619 / 1813 / 1897 |
| Recarga en el proceso vivo | 119 / 127 / 132 | 133 / 139 / 139 |
| Cambio de medida hasta actualizar el SVG y alcanzar el siguiente callback de animación | 23 / 29 / 32 | 23 / 26 / 26 |

Cada lanzamiento usa un proceso y perfil nuevos con la caché del SO ya activa. El tiempo incluye la preparación y navegación de Chromium o el arranque de Tauri y la carga por su protocolo local. La marca en la página excluye la espera del controlador CDP. La recarga mide un proceso vivo y la interacción utiliza un clic sintético dentro de la página. Ambos candidatos quedaron por debajo de 2 s al lanzar y 100 ms al cambiar de vista en este piloto. Quedan la presentación real de cuadros, el arranque en caliente como operación de escritorio y el dashboard completo. El primer run se ejecutó en otra VM y solo sirve como prueba funcional y de puesta a punto del guion.

- Electron `v1.9.0` (`8ef2634`, Electron 45.2.1) publicó un NSIS Windows x64 de 442.277.413 bytes. Su CI verificó instalación por usuario, arranque de servicios, importación sintética y conservación de estado tras reinstalar. El modo de prueba omitía la ventana. Queda medir el mismo piloto visual en un contenedor Electron y probar la actualización, firma y recuperación del candidato que se seleccione. [Release histórica](https://github.com/Goumes/riot_soloq_analyzer/releases/tag/v1.9.0) · [Prueba del instalador](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/45023845806/job/137213212796)
- Quedan las variantes equivalentes PWA e híbrida, los recorridos con dashboard, vídeo y respaldo, y las medidas de procesos y cuadros bajo carga. La web actual permite probar el Coach con un puente local, con callbacks excluidos del modo alojado. La prueba de una variante híbrida alojada depende del límite autenticado de perfil y turno. [Transporte del Coach](../../../web/lib/server/chat-resources.ts) · [Límite del callback](../../../web/lib/server/api.ts)
- Medir el impacto durante una partida requiere un Windows físico autorizado con un guion repetible. Los runners Windows de GitHub son máquinas virtuales y Vanguard requiere un entorno compatible. La decisión 2.1 queda pendiente de la comparación y de los controles de seguridad. [Runners de GitHub](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) · [Compatibilidad de Vanguard](https://support.riotgames.com/en-us/riot/performance/error-van-138)
