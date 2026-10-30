# SoloQ Lab · aplicación web

La instalación y el arranque de la aplicación completa se realizan desde la raíz
del proyecto. Consulta [el README principal](../README.md).

```bash
npm run setup
npm start
```

Este directorio contiene la interfaz React, la API TypeScript y las migraciones.
Usa Vinext/Vite y el runtime local de Cloudflare para SQL D1 y objetos R2.
Las dependencias y los ejecutores necesarios están declarados en este proyecto.

Desde la raíz, `npm run dev` inicia web y coach en desarrollo; `npm run build`
genera la compilación y el companion descargable. Las comprobaciones son
`npm test`, `npm run typecheck`, `npm run lint` y `npm run test:e2e`.

Los comandos equivalentes dentro de `web/` sirven para trabajar sólo con la capa
web; no arrancan el puente del coach. Los datos persistentes viven en
`.wrangler/state/` y la configuración privada en `.dev.vars`. No forman parte de
`dist/` y deben conservarse al recompilar.

Consulta [la arquitectura](../docs/architecture.md),
[el coach](../docs/coach-bridge.md) y [las repeticiones](../docs/replays.md).
