## 1. Recorrido de revisión

- [x] 1.1 Reproducir con `web/e2e/evolution.spec.ts` y `web/e2e/ux.spec.ts` el recorrido actual desde un indicador filtrado. Registrar dónde se pierde foco, cobertura o contexto y contrastar el cero con la ausencia usando la muestra de `stabilize-profile-core`.
- [x] 1.2 Entregar el recorrido desde Evolución hasta el contexto de partida y Plan con los valores del catálogo. Probar cierre, Atrás, enlace directo y recarga mediante Chromium. Verificar indicador, filtros y foco al regresar.
- [x] 1.3 Cambiar de perfil durante una carga con IDs coincidentes. Verificar en `web/e2e/profiles.spec.ts` que una respuesta tardía conserva el perfil nuevo y que el retorno queda dentro de su contexto.

## 2. Verificación

- [ ] 2.1 Probar recuperación de foco, lector de pantalla, contraste, navegación con teclado, estados vacío/cero y conservación de filtros en una ventana Windows con WebView2 y fixtures sintéticos. Comprobar alternativa textual, zoom 200 % y vídeo local en el recorrido. Reutilizar las comprobaciones Chromium en desarrollo; validar móvil, tablet y VOD externos al retomar ese alcance.

- **Bloqueo.** 2.1 Se necesita una sesión interactiva de Windows x64 con la aplicación Tauri, WebView2 y lector de pantalla. El entorno de implementación es Linux. La prueba de escritorio existente reproduce vídeo desde Mis partidas y no cubre por sí sola el recorrido de Evolución.

### Reanudación en Windows

Registrar SHA, versiones de Windows, WebView2 y lector, resolución y resultados por paso. Usar cuentas sintéticas como las de `web/e2e/ux.spec.ts` y `profiles.spec.ts`, con partida compartida por ID. No incorporar datos reales.

1. Con Narrador y solo teclado, seleccionar Muertes por partida y diez partidas por bloque en el objetivo de supervivencia. Comprobar lectura del indicador, periodos, unidades y coberturas. Contrastar el marcador de `evolution.spec.ts` con 0 CS/min y con el dato ausente. Verificar que se anuncia la limitación sin depender del color.
2. Abrir la partida con Intro, reproducir y desplazar un WebM local sin red, pasar al objetivo del Plan y abrir su partida de práctica. Recargar y cerrar. Verificar el foco en el mismo botón. Pulsar Atrás y comprobar indicador, filtro y foco en la partida original.
3. Repetir al 200 % de zoom real. Comprobar que los textos y el foco son visibles, que se puede recorrer y cerrar el diálogo y que el contraste medido alcanza 4,5:1 en texto normal y 3:1 en texto grande y controles. Cambiar de perfil y comprobar que Adelante descarta el detalle anterior.

### Evidencia de 1.1 a 1.3

Rama `feat/review-return`, base `156f2f6`, código y pruebas `127878e`. WSL2 x64 6.18.58.1, Node 22.23.4, Playwright 1.64.1 y Chromium. Tras `npm run build`, ejecutar desde web `npm run test:e2e -- evolution.spec.ts profiles.spec.ts ux.spec.ts -g 'Adelante descarta|partida pendiente|indicador filtrado|marcador sin cronología'`. Pasaron los cuatro casos. También pasaron typecheck, lint y las 269 pruebas unitarias.

- **1.1** Compilación web aislada de `156f2f6` con los mismos fixtures de Evolución y UX. La cobertura ya mostraba 5 de 5 y 0 de 5 con sus fechas. El marcador de `segmented-roundtrip.mjs` se reprodujo con el mismo jugador de riot-parity, sin cronología y con dos variantes del campo de súbditos. El normalizador produjo 0 y null. La vista mostraba «0» sin unidad y «—». Cerrar el enlace directo dejó el foco en BODY. En el objetivo de supervivencia con muertes y diez partidas por bloque, faltaba el acceso al Plan y el botón quedó sin foco tras recargar el detalle y cerrar.
- **1.2** El grupo textual usa nombre y unidad del catálogo. La ausencia se identifica como «Sin datos». El detalle de Evolución enlaza al objetivo activo de su rol y sustituye la entrada del detalle por Plan para que Atrás regrese al indicador. Desde Plan se usa la última partida del bloque de revisión del objetivo. Verificados vínculo, teclado, recarga, cierre, Atrás, foco, métrica y tamaño de bloque. El vídeo sintético VP8 se reprodujo y desplazó sin red. La comprobación de desbordamiento a 720 × 500 solo cubre redistribución del contenido.
- **1.3** Dos perfiles con EUW1_9000001. Intercalar un enlace directo durante la selección, retener la respuesta del primer perfil hasta que aparezca el segundo y comprobar la cabecera de la nueva petición y el foco al volver. Adelante descarta el detalle, pestaña y minuto de la otra cuenta. La revisión independiente señaló el hueco de cobertura del historial y los orígenes sin identificar en notas, momentos y lecturas. Se asignó propietario también a enlaces directos y se añadieron destinos de foco, incluidos los momentos de carga diferida.
