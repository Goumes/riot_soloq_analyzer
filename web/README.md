# SoloQ Lab · aplicación web

La instalación y el arranque de la aplicación completa se realizan desde la raíz
del proyecto. Consulta [el README principal](../README.md).

```bash
npm run setup
npm start
```

Este directorio contiene la interfaz React/Vite, la API TypeScript del Worker
y las migraciones de D1. Desde la raíz, `npm run dev` inicia la web con recarga y
`npm run build` genera la compilación. El coach local se inicia aparte.

Para comprobar la capa web consulta los comandos del README principal. Los datos
locales de Wrangler y `.dev.vars` tienen su propio ciclo de vida fuera de `dist/`.

Consulta [la arquitectura](../docs/architecture.md),
[el coach](../docs/coach-bridge.md) y [el despliegue](../docs/releases.md).
