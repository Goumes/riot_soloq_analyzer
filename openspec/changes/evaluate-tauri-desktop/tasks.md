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

- Electron `v1.9.0` (`8ef2634`, Electron 45.2.1) publicó un NSIS Windows x64 de 442.277.413 bytes. Su CI verificó instalación por usuario, arranque de servicios, importación sintética y conservación de estado tras reinstalar. El modo de prueba omitía la ventana. El laboratorio posterior mide esa misma versión de Electron con el piloto visual. La actualización, firma y recuperación nativas quedan pendientes para el candidato que se seleccione. [Release histórica](https://github.com/Goumes/riot_soloq_analyzer/releases/tag/v1.9.0) · [Prueba del instalador](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/45023845806/job/137213212796)

### Cuatro candidatos en Windows

El primer run con Electron descartó la comparación porque Windows redujo su viewport a 1024 × 720. El run de `0264346` pasó la prueba funcional y verificó 960 × 680 CSS con DPR 1 en los cuatro casos. Usó Windows Server 2025 x64, AMD EPYC 9V74 con 4 CPU lógicas, 16 GiB de RAM, disco virtual NVMe y plan de alto rendimiento. Se comprobaron los hashes del archivo y del ejecutable y se recalcularon los percentiles de las 120 muestras. [Run Windows](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47506713478) · [Muestras y recursos](evidence/windows-candidates-0264346.json) · [Muestras PWA](evidence/windows-pwa-0264346.json)

| Medida, p50 / p95 / p99 en ms | Chromium 156 | Tauri/WebView2 158 | Electron 45.2.1 | PWA offline |
|---|---:|---:|---:|---:|
| Apertura hasta el gráfico disponible | 585 / 970 / 1069 | 1517 / 1685 / 1767 | 412 / 479 / 608 | 571 / 594 / 609 |
| Recarga | 95 / 106 / 107 | 101 / 114 / 114 | 79 / 87 / 92 | 96 / 101 / 108 |
| Cambio de medida | 21 / 30 / 30 | 20 / 28 / 31 | 26 / 31 / 31 | 18 / 33 / 34 |

Chromium, Tauri y Electron usaron procesos nuevos, perfiles temporales y ventanas visibles, con un calentamiento descartado y orden rotado. La PWA usó Chromium sin interfaz, con un perfil ya instalado y el servidor apagado. Su apertura incluye iniciar el proceso y enviar la orden de DevTools. Con el proceso iniciado, la orden de apertura dio 273/300/302 ms. Las pruebas cubren la vista de rango y sus modos de apertura instrumentados.

| Recursos en reposo | Chromium | Tauri | Electron |
|---|---:|---:|---:|
| CPU sobre todos los procesadores lógicos | 0,188 % | 0,046 % | 0,000 % |
| Suma de memoria residente, MiB | 452,2 | 340,8 | 278,5 |
| Suma de memoria residente privada, MiB | 124,0 | 75,0 | 74,1 |

Se muestreó un minuto por candidato con los procesos del contenedor y sus descendientes. No se observó rotación de procesos entre las dos muestras. La suma residente puede contar páginas compartidas varias veces y la suma privada las excluye. Queda pendiente comprobar el presupuesto de 200 MB totales con memoria compartida deduplicada. Los 120 intervalos de animación por candidato dieron 16 ms en p50, p95 y p99. Se midieron callbacks del renderizador durante desplazamiento y cambio de medida. Quedan los cuadros presentados y la comparación durante el juego.

## Recorridos web, PWA e híbrido local

- Chromium 156 instaló el piloto PWA en un perfil temporal y lo reabrió en modo autónomo tras cerrar el proceso y apagar el servidor. Se verificaron la recarga desde el service worker, 0 LP, cuatro observaciones, el hueco, iconos y cambio de medida. La caché incluyó 18 recursos sintéticos y excluyó las rutas de API. Dos ensayos WSL2 con 30 aperturas por proceso y el perfil preinstalado dieron p95 de 476 y 479 ms para proceso más apertura, 111 y 106 ms para recarga offline y 33 y 32 ms para el cambio de medida. Quedan la apertura desde el sistema y el ensayo con datos privados cuando exista persistencia local. [Guion PWA](../../../experiments/desktop-pwa/README.md)
- En el ensayo de actualización PWA, un recurso ausente impidió activar el nuevo worker y la versión anterior siguió cargando offline. Al restaurar el recurso, el nuevo worker tomó el control, eliminó la caché antigua y volvió a abrir el piloto sin servidor. [Guion de recuperación](../../../experiments/desktop-pwa/check-update.mjs)
- La compilación de producción de `f004b5f` con Worker local y cinco partidas sintéticas mostró las estadísticas del dashboard a 1440 × 1000 en 211/227/234 ms p50/p95/p99. La repetición dio 197/239/248 ms. Cada ensayo midió 30 navegaciones en contextos nuevos del mismo Chromium 156 en WSL2, tras un calentamiento descartado, desde el origen temporal de la navegación hasta el callback de animación posterior a detectar el resumen en el DOM. El navegador reprodujo y buscó a 0,7 s en un WebM sintético elegido con el control de archivo, con la red del navegador desconectada. Una selección vacía de archivos conservó el vídeo anterior. Quedan el diálogo del sistema y la prueba en los otros motores. [Guion web](../../../experiments/desktop-web/README.md)
- El recorrido con Worker local y puente Python usó un proveedor sintético y completó un turno por streaming. Dos entregas autenticadas con intervalos solapados fueron aceptadas, con una inferencia, un par de mensajes, identificadores estables y un único resultado del reintento. La exportación conservó las cinco partidas y la respuesta. El streaming siguió activo durante el ensayo. Pasaron también 15 E2E dirigidas, 57 pruebas Node y 42 pruebas Python, incluida la restauración v3 de 1.001 partidas y sus relaciones en las pruebas Node. Quedan la carrera sin streaming, la matriz de identidad y perfil y el ensayo alojado. [Guion web](../../../experiments/desktop-web/README.md) · [Tareas de seguridad](../harden-security/tasks.md)
- La comparación de carga durante una partida requiere Windows físico. Quedan también el dashboard equivalente entre contenedores, la señal pospartida y el ciclo de actualización y recuperación del candidato. La decisión 2.1 depende de esas comprobaciones y de los límites de seguridad. [Guion físico](physical-windows.md)
