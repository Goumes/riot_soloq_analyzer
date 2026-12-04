## 1. Evaluación

- [x] 1.1 Acordar la matriz de recorridos, permisos mínimos, respaldo y métricas para web y escritorio.
- [ ] 1.2 Ejecutar las comprobaciones reproducibles y, si un criterio necesita un prototipo, medirlo con datos sintéticos y documentar el entorno.

## 2. Decisión

- [ ] 2.1 Publicar un ADR con decisión, resultados de la matriz, riesgos de distribución y condiciones de reevaluación.

## Evidencia y reanudación

- Base `f005065` en `experiment/evaluate-tauri-desktop`. `npm run build` compiló la web privada y `npm run build:rank-preview` compiló el piloto. `npm run test:rank-preview` pasó en Chromium con la build servida en loopback. La prueba cubre 0 LP, subida, bajada, el corte, el cambio de vista y ausencia de accesos a la API o a recursos externos.
- En Linux WSL2 x64 6.18.58.1, AMD Ryzen 7 5700X3D, Node 22.23.4 y Chromium 156.0.8078.4 sin interfaz, se hicieron 30 repeticiones del piloto web a 1080 × 850. Para repetir, ejecuta `npm run build:rank-preview`, inicia `npm run preview:rank-preview` y ejecuta `node web/scripts/benchmark-rank-preview.mjs` desde otra terminal. El script emite muestras y percentiles en milisegundos.

| Medida del piloto web | p50 | p95 | p99 |
|---|---:|---:|---:|
| Nuevo proceso Chromium hasta gráfico visible, con caché del SO | 291 | 327 | 327 |
| Recarga en el mismo navegador hasta gráfico visible | 113 | 122 | 138 |
| Clic de Playwright hasta dos callbacks de animación tras detectar el botón pulsado | 79 | 89 | 104 |

La medida de interacción incluye la automatización y sirve como aproximación. La presentación del gráfico actualizado requiere instrumentación de cuadros en el recorrido comparativo.

- La evidencia nativa disponible es el arranque y la prueba funcional de WebView2 del candidato `195f33d`, más la valoración cualitativa de arranque y fluidez en Windows. Los tiempos de compilación de CI tienen su propia unidad de comparación. [Registro del piloto](../archive/2026-12-04-windows-rank-preview/tasks.md)
- La revisión de seguridad local pasó 24 pruebas web de identidad, respaldo y contratos, y 42 pruebas Python del puente. Quedan la matriz de aislamiento de extremo a extremo y la correlación e idempotencia concurrente del callback. [Tareas de seguridad](../harden-security/tasks.md)
- Para completar 1.2, ejecutar el guion en el mismo Windows con los candidatos comparables. Incorporar el instalador histórico, las variantes equivalentes de PWA e híbrida, las medidas de procesos y cuadros, el dashboard con historial y la carga durante el juego. La muestra de Chromium en WSL2 mide solo la vista de rango y sirve de control local para el guion. La decisión 2.1 queda pendiente de la comparación y los controles de seguridad.
