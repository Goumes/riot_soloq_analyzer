# Comparación del dashboard con cinco partidas sintéticas

Compila el cliente y el Worker con `npm run build`. El ensayo ejecuta esa compilación en Miniflare con una base D1 efímera y aplica las migraciones versionadas. Inserta por la API cinco partidas derivadas de la fixture E2E y bloquea la red externa del Worker y del navegador. La configuración del ensayo solo activa el modo local en `127.0.0.1`. Para ejecutar Chromium desde la raíz con Node 22:

```sh
npm --prefix web ci
npm --prefix web exec -- playwright install chromium
npm run build
node --experimental-transform-types experiments/desktop-dashboard/benchmark.mjs > dashboard.json
```

La variante Windows compara la misma compilación en Chromium, Tauri/WebView2 y Electron. Cada candidato abre antes una ruta de salud del Worker. Se descarta una ejecución de calentamiento y se alterna el orden de los candidatos durante 30 muestras con viewport CSS de 960 × 680 y DPR 1.

La ventana está abierta al iniciar la medida del dashboard. El tiempo parte del origen temporal de la navegación y acaba en un callback de animación tras detectar el resumen en el DOM. El historial y el filtro por identificador se miden desde el evento sintético hasta el callback siguiente a observar el número esperado de filas. El calentamiento comprueba la cronología y la exportación de las cinco partidas. También reproduce en modo offline un WebM VP8 sintético común, busca el segundo 0,7 y comprueba que una selección vacía conserva el vídeo. El informe conserva las muestras, el viewport, los percentiles, el entorno, la versión de cada motor y la huella del archivo reproducido. [Ensayo web de reproducción offline](../desktop-web/README.md)
