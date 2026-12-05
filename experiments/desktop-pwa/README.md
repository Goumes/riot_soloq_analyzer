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

Para probar la interfaz de instalación del navegador, ejecuta `node experiments/desktop-pwa/server.mjs`, abre `http://127.0.0.1:5177/` en un perfil desechable y usa el menú de instalación de Chromium. La automatización cubre instalación por protocolo y uso offline. La integración con accesos directos del sistema y la persistencia de perfiles privados corresponden a otros ensayos.

[Manifiestos e instalabilidad](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) · [Dominio PWA de DevTools](https://chromedevtools.github.io/devtools-protocol/tot/PWA/)
