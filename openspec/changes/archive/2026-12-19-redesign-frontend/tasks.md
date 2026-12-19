## 1. Recorrido de revisión

- [x] 1.1 Reproducir con `web/e2e/evolution.spec.ts` y `web/e2e/ux.spec.ts` el recorrido actual desde un indicador filtrado. Registrar dónde se pierde foco, cobertura o contexto y contrastar el cero con la ausencia usando la muestra de `stabilize-profile-core`.
- [x] 1.2 Entregar el recorrido desde Evolución hasta el contexto de partida y Plan con los valores del catálogo. Probar cierre, Atrás, enlace directo y recarga mediante Chromium. Verificar indicador, filtros y foco al regresar.
- [x] 1.3 Cambiar de perfil durante una carga con IDs coincidentes. Verificar en `web/e2e/profiles.spec.ts` que una respuesta tardía conserva el perfil nuevo y que el retorno queda dentro de su contexto.

## 2. Verificación

- [x] 2.1 Probar recuperación de foco, lector de pantalla, contraste, navegación con teclado, estados vacío/cero y conservación de filtros en una ventana Windows con WebView2 y fixtures sintéticos. Comprobar alternativa textual, zoom 200 % y vídeo local en el recorrido. Reutilizar las comprobaciones Chromium en desarrollo; validar móvil, tablet y VOD externos al retomar ese alcance.

### Aceptación funcional del 19 de diciembre de 2026

El responsable confirmó que realizó ambas pruebas y que todo funcionó correctamente. Identificó el ZIP `2bfa906`, con referencia RC.6 (`90cda8f`) y candidato `2bfa90630c90db576d950fe7c1eeebd8dc07dcdc`, host Tauri x64 de RC.6 y perfiles sintéticos aislados. El guion cubre lectura, teclado, vídeo, retorno y cambio de perfil. Se acepta el recorrido en Windows con WebView2 sin incidencias comunicadas.

La confirmación es global. No se comunicaron versiones de Windows, WebView2 o Narrador, resolución, mediciones instrumentales en Windows ni tiempos por paso. Las cifras de contraste proceden de Chromium. El resultado se limita al recorrido del paquete probado. La comparación cuantitativa pertenece a `validate-strategic-outcomes` 2.1. La PR [#54](https://github.com/Goumes/riot_soloq_analyzer/pull/54) integró el ajuste en `7011d34` tras trasladar la regla CSS y verificar los mismos colores efectivos.

### Guion de Windows

Registrar SHA, versiones de Windows, WebView2 y lector, resolución y resultados por paso. Usar cuentas sintéticas como las de `web/e2e/ux.spec.ts` y `profiles.spec.ts`, con partida compartida por ID. No incorporar datos reales.

1. Con Narrador y solo teclado, seleccionar Muertes por partida y diez partidas por bloque en el objetivo de supervivencia. Comprobar lectura del indicador, periodos, unidades y coberturas. Contrastar el marcador de `evolution.spec.ts` con 0 CS/min y con el dato ausente. Verificar que se anuncia la limitación sin depender del color.
2. Abrir la partida con Intro, reproducir y desplazar un WebM local sin red, pasar al objetivo del Plan y abrir su partida de práctica. Recargar y cerrar. Verificar el foco en el mismo botón. Pulsar Atrás y comprobar indicador, filtro y foco en la partida original.
3. Repetir al 200 % de zoom real. Comprobar que los textos y el foco son visibles, que se puede recorrer y cerrar el diálogo y que el contraste medido alcanza 4,5:1 en texto normal y 3:1 en texto grande y controles. Cambiar de perfil y comprobar que Adelante descarta el detalle anterior.

### Evidencia de 1.1 a 1.3

Rama `feat/review-return`, base `156f2f6`, código y pruebas `127878e`. WSL2 x64 6.18.58.1, Node 22.23.4, Playwright 1.64.1 y Chromium. Tras `npm run build`, ejecutar desde web `npm run test:e2e -- evolution.spec.ts profiles.spec.ts ux.spec.ts -g 'Adelante descarta|partida pendiente|indicador filtrado|marcador sin cronología'`. Pasaron los cuatro casos. También pasaron typecheck, lint y las 269 pruebas unitarias.

- **1.1** Compilación web aislada de `156f2f6` con los mismos fixtures de Evolución y UX. La cobertura ya mostraba 5 de 5 y 0 de 5 con sus fechas. El marcador de `segmented-roundtrip.mjs` se reprodujo con el mismo jugador de riot-parity, sin cronología y con dos variantes del campo de súbditos. El normalizador produjo 0 y null. La vista mostraba «0» sin unidad y «—». Cerrar el enlace directo dejó el foco en BODY. En el objetivo de supervivencia con muertes y diez partidas por bloque, faltaba el acceso al Plan y el botón quedó sin foco tras recargar el detalle y cerrar.
- **1.2** El grupo textual usa nombre y unidad del catálogo. La ausencia se identifica como «Sin datos». El detalle de Evolución enlaza al objetivo activo de su rol y sustituye la entrada del detalle por Plan para que Atrás regrese al indicador. Desde Plan se usa la última partida del bloque de revisión del objetivo. Verificados vínculo, teclado, recarga, cierre, Atrás, foco, métrica y tamaño de bloque. El vídeo sintético VP8 se reprodujo y desplazó sin red. La comprobación de desbordamiento a 720 × 500 solo cubre redistribución del contenido.
- **1.3** Dos perfiles con EUW1_9000001. Intercalar un enlace directo durante la selección, retener la respuesta del primer perfil hasta que aparezca el segundo y comprobar la cabecera de la nueva petición y el foco al volver. Adelante descarta el detalle, pestaña y minuto de la otra cuenta. La revisión independiente señaló el hueco de cobertura del historial y los orígenes sin identificar en notas, momentos y lecturas. Se asignó propietario también a enlaces directos y se añadieron destinos de foco, incluidos los momentos de carga diferida.

### Contraste de 2.1

- Reproducción en Chromium completada sobre `0e5aed0`, misma web que `707660f`. axe-core 4.10.3 detectó cinco textos insuficientes en Evolución, incluidos los dos textos del pie de página. Etiqueta y descripción lateral, nota de fuente y pie usan colores propios sobre dos fondos sólidos.
- Corrección aplicada con el color secundario de la aplicación. El nuevo escenario de ux.spec.ts mide los fondos efectivos.
- Regresión verificada en Chromium. Se trasladó la regla a ux.css para conservar el formato de la hoja global. Una repetición leyó un elemento sin estilos durante el arranque. Tras esperar al indicador y leer el DOM de forma síncrona en `361262830e5f43497d91cb5790449f55d3197611`, las tres repeticiones de cada escenario pasaron (6 de 6). La confirmación visual de Windows no aporta valores instrumentales de controles, foco ni fondos compuestos.

En `2bfa90630c90db576d950fe7c1eeebd8dc07dcdc`, WSL2 x64, Node 22.23.4 y Playwright 1.64.1, se superó el mínimo de 4,5:1 en los fondos de la barra lateral y de la página. Tras el build, `npm --prefix web run test:e2e -- ux.spec.ts -g 'textos secundarios|indicador filtrado'` pasó 2/2. Pasaron también tipos, lint, 269 pruebas web y cinco del repositorio con Gitleaks en el worktree.

Comprobación adicional con axe-core 4.10.3 en Chromium y un perfil sintético de 20 partidas. Evolución, detalle con vídeo y Plan a 1280 × 720 y Evolución a 720 × 500 quedaron sin infracciones detectadas de contraste tras estabilizar la vista. Hubo 85, 98, 21 y 80 elementos sin veredicto automático de contraste respectivamente. El tamaño reducido solo comprueba redistribución. El ZIP de prueba `707660f` entregado antes de este ajuste sirve para navegación y vídeo. El responsable usó el ZIP corregido que se identifica a continuación.

En `45e790e913465ebb84080b1e974f4fa08c011186` se repitió la medición tras el traslado de la regla. El ZIP de prueba actualizado de `2bfa906` (SHA-256 `4d20818647685a8c6bbb3815461394ed7ca8fbfb84bd229e906c4e4f3372e9e1`) y la nueva compilación de la PR dan los mismos colores efectivos. Chromium resuelve `--muted` a `#a2b0bf` en la aplicación. La relación es 8,16:1 sobre `#0e1722` y 8,51:1 sobre `#0b121b`. Ambos recorridos conservaron el filtro de diez partidas, Muertes por partida y el foco tras volver del Plan. La versión actualizada del ZIP usa dos perfiles con 20 ID de partida comunes. Cada versión mantiene su propia base de datos. El host de RC.6 usa un lanzador de prueba sin Riot ni Coach.
