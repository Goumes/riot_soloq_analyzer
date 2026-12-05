# Piloto de rango como PWA

Desde la raíz, instala las dependencias de interfaz y Chromium si faltan, compila el piloto de rango y ejecuta la comprobación.

```bash
npm --prefix web ci
npm --prefix web exec -- playwright install chromium
npm run build:rank-preview
node experiments/desktop-pwa/check.mjs
```

La prueba usa Chromium completo en modo headless. En Linux puede requerir las dependencias del navegador que instala Playwright con `install --with-deps chromium`.

El servidor sirve la compilación de producción del piloto con un manifiesto y un service worker añadidos en un puerto libre de loopback. La prueba comprueba el manifiesto con DevTools, instala la PWA en un perfil temporal y reinicia el proceso de Chromium con el servidor ya apagado. Lanza la aplicación instalada en modo autónomo y comprueba la recarga desde el service worker. En ambas aperturas verifica el 0 LP, las cuatro observaciones, el hueco, los iconos y el cambio de medida. La caché contiene únicamente los recursos sintéticos del piloto y la ruta de API queda fuera.

Para medir la PWA preinstalada sin red, añade `--benchmark` a la comprobación y guarda la salida JSON.

```bash
node experiments/desktop-pwa/check.mjs --benchmark > pwa-offline.json
```

La comprobación funcional sirve de calentamiento. Después, el guion reabre el mismo perfil temporal en 30 procesos nuevos de Chromium, con el servidor apagado y una superficie CSS de 1028 × 749 con DPR 1. Registra el tiempo hasta la marca de render del gráfico desde que empieza el proceso y desde la orden de apertura de DevTools. También registra la recarga desde el service worker y el cambio de medida hasta que cambia la curva SVG y transcurre el siguiente cuadro de animación. El JSON incluye las muestras, p50, p95, p99, el entorno y la huella de los recursos de caché. Los tiempos de proceso incluyen el controlador de DevTools y corresponden al perfil ya instalado.

En WSL2 x64 6.18.58.1 con un Ryzen 7 5700X3D, Node 22.23.4 y Chromium 156.0.8078.4 se obtuvieron estos resultados del piloto preinstalado sin red. [30 muestras y entorno](evidence/wsl2-chromium-156.0.8078.4.json)

| Medida en ms                            | p50 | p95 | p99 |
| --------------------------------------- | --: | --: | --: |
| Proceso nuevo y apertura por DevTools   | 413 | 476 | 517 |
| Orden de apertura con Chromium iniciado | 231 | 271 | 298 |
| Recarga desde el service worker         |  97 | 111 | 114 |
| Cambio de medida                        |  26 |  33 |  33 |

Para probar la interfaz de instalación del navegador, ejecuta `node experiments/desktop-pwa/server.mjs`, abre `http://127.0.0.1:5177/` en un perfil desechable y usa el menú de instalación de Chromium. La automatización cubre instalación por protocolo y uso offline. La integración con accesos directos del sistema y la persistencia de perfiles privados corresponden a otros ensayos.

`node experiments/desktop-pwa/check-update.mjs` comprueba la recuperación de una actualización en el mismo origen. Una respuesta 404 impide activar el nuevo worker y la versión anterior sigue cargando offline. Al restablecer el recurso, se activa la versión nueva, se elimina la caché anterior y el piloto vuelve a abrir sin servidor.

[Manifiestos e instalabilidad](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) · [Dominio PWA de DevTools](https://chromedevtools.github.io/devtools-protocol/tot/PWA/)
