## Context

`develop` local partió de `6891426` y `origin/develop` estaba en `b95f87d`. El producto web calcula `rankTrajectory` sobre observaciones guardadas y renderiza los tramos con Recharts. El experimento complementa la auditoría estratégica y registra una parte de la matriz de `evaluate-tauri-desktop`.

La edición Electron de `v1.9.0` conserva su historial de instalación y migración. `2a399cf` cerró handles SQLite abiertos y añadió supervisión de procesos. `66b6bd5` instrumentó el arranque instalado y ajustó el cierre con trabajo pendiente. `96363b0` incorporó Node verificado, `5487213` corrigió dependencias omitidas en el paquete y `8d447e7` publicó el instalador desde el runner que lo verificó. La transición a web de `586d757` conserva esa referencia y deja abierta la comparación de rendimiento. El piloto evita depender de un servidor y del conjunto de runtimes auxiliares en este recorrido. Conserva la distinción de aquella CI entre compilar y arrancar el paquete distribuible.

## Decisions

- Mantener la vista React compartida y servirla como entrada estática de Vite, con datos sintéticos en memoria y reloj fijo. La entrada web aporta las acciones de cuenta y refresco. La entrada de demostración aporta procedencia sintética y detalle mínimo de partida.
- Empaquetar esa entrada con Tauri y WebView2, con identificador independiente, navegación local y sin capacidades nativas concedidas. Rust se limita a abrir la ventana. El ADR 0002 sigue rigiendo el motor.
- Publicar un ejecutable portable x64 para Windows con WebView2 instalado, con retención de 14 días. El runner de Windows debe arrancar el mismo binario que se sube y verificar el DOM del WebView. Una prueba de navegador adicional comprueba regresiones sin depender de Windows.

- WebView2 150 y posteriores aplican una política distinta a procesos elevados. En el runner desechable se configura CDP en loopback con una entrada HKLM limitada al nombre del ejecutable durante la prueba. Se registra la versión efectiva y se elimina la entrada al terminar. El mismo binario se prueba y se sube. [Incidencia de Wry](https://github.com/tauri-apps/wry/issues/1782).
- Swatinem/rust-cache conserva el registro y las dependencias Rust compiladas de Windows por toolchain, manifiesto, lockfile, opciones de Tauri y configuración de Cargo. Cargo recompila el binario de la aplicación con los assets de cada commit. Un caché genérico requeriría mantener la selección y limpieza de rutas. Una caché exclusiva del registro repetiría la compilación costosa. La caché puede guardarse si falla el smoke posterior para reaprovechar la compilación durante el diagnóstico. [rust-cache](https://github.com/Swatinem/rust-cache/tree/d1527c8f67ef9af357290475d4af4b0fab8f12e0).

## Risks / Trade-offs

La web actual depende del Worker para los perfiles y una PWA necesitaría resolver la caché y el ciclo de instalación antes de acreditar el recorrido offline. Tauri permite comparar un WebView del sistema con una instalación nativa mínima. Electron puede distribuir su Chromium y es una referencia recuperable en `v1.9.0`, con un mayor alcance de binarios y servicios en la implementación anterior. Una app nativa sin WebView exigiría otra implementación de la vista. La elección de este piloto es reversible. La medición comparativa de esos recorridos sigue en `evaluate-tauri-desktop`.

La prueba requiere WebView2 Evergreen previamente instalado. Windows puede mostrar SmartScreen porque el ejecutable de prueba carece de firma. Firma, instalador y actualización se evalúan después del punto de control.
