## Context

`develop` local partió de `6891426` y `origin/develop` estaba en `b95f87d`. El producto web calcula `rankTrajectory` sobre observaciones guardadas y renderiza los tramos con Recharts. El experimento complementa la auditoría estratégica y registra una parte de la matriz de `evaluate-tauri-desktop`.

## Decisions

- Mantener la vista React compartida y servirla como entrada estática de Vite, con datos sintéticos en memoria y reloj fijo. La entrada web aporta las acciones de cuenta y refresco. La entrada de demostración aporta procedencia sintética y detalle mínimo de partida.
- Empaquetar esa entrada con Tauri y WebView2, con identificador independiente, navegación local y sin capacidades nativas concedidas. Rust se limita a abrir la ventana. El ADR 0002 sigue rigiendo el motor.
- Publicar un ejecutable portable x64 para Windows con WebView2 instalado, con retención de 14 días. El runner de Windows debe arrancar el mismo binario que se sube y verificar el DOM del WebView. Una prueba de navegador adicional comprueba regresiones sin depender de Windows.

## Risks / Trade-offs

La web actual depende del Worker para los perfiles y una PWA necesitaría resolver la caché y el ciclo de instalación antes de acreditar el recorrido offline. Tauri permite comparar un WebView del sistema con una instalación nativa mínima. Electron puede distribuir su Chromium y es una referencia recuperable en `v1.9.0`, con un mayor alcance de binarios y servicios en la implementación anterior. Una app nativa sin WebView exigiría otra implementación de la vista. La elección de este piloto es reversible. La medición comparativa de esos recorridos sigue en `evaluate-tauri-desktop`.

La prueba requiere WebView2 Evergreen previamente instalado. El ejecutable de prueba es unsigned y Windows puede mostrar SmartScreen. Firma, instalador y actualización se evalúan después del punto de control.
