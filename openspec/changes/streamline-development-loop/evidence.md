# Preparación y reanudación

Base `be3524afeecc86ad2b7d6ac4ed3661434da5544a`, Linux x86_64, Node 22.23.4, npm 10.9.9, OpenSpec 2.2.0 y caché npm local. Una muestra por celda en /tmp. Tiempos acumulados en segundos desde checkout terminado, sin red de GitHub. Sin inferencia estadística.

| Caso | Copia | npm listo | Tarea | spec:check |
|---|---|---:|---:|---:|
| Plan | Clon | 7.054 | 7.144 | 7.905 |
| Plan | Worktree | 0 | 0.086 | 0.839 |
| Mixto | Clon | 7.205 | 7.295 | 8.283 |
| Mixto | Worktree | 0 | 0.099 | 0.818 |

Para cada caso clonar localmente con `git clone --no-local` y crear un worktree detached de la misma revisión. Usar CI=true, OPENSPEC_TELEMETRY=0 y OPENSPEC_NO_UPDATE_CHECK=1. Medir con reloj monotónico `npm ci --prefer-offline --no-audit --fetch-retries=0` en el clon y prepararlo antes del reloj en el worktree. Ejecutar `node scripts/project-status.mjs --offline`. En la base fue necesario añadir dos consultas locales por muestra con grep para extraer la fila 0 y primera tarea pendiente. Añadir una línea vacía a .openspec.yaml del cambio y en el caso mixto otra a coach_bridge/__init__.py. Confirmar en commit sintético, ejecutar `bash scripts/ci-product-changed.sh $(git rev-parse HEAD^)` y `npm run spec:check`. Cero consultas remotas por muestra. En ambos casos se seleccionaron producto y puente, una build Linux, presupuestos, navegador y Worker, cero ensayos Windows.

Como referencia de jobs equivalentes ver [matriz previa](../archive/2026-12-18-streamline-desktop-delivery/evidence/ci-matrix.md) para documentación, Python y batería ordinaria. En la base pasaron [web](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50364267755) y [OpenSpec](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50364267857).

En el clon temporal, el diagnóstico identificó el escáner ausente y la instalación sin red falló sin modificar hooks. Con acceso a la publicación, dos ejecuciones consecutivas de preparación plan conservaron lockfiles, cambios en package.json y skills. La segunda reutilizó Gitleaks 8.30.1. La prueba de hooks cubre ruta configurada y directorio por defecto.

En la copia de desarrollo el barrido completo de formato tardó 6.03 s y encontró 32 archivos heredados. La comprobación conservadora de calidad tardó 6.88 s con huellas de esos archivos y cinco entradas Cargo y Python. Las huellas solo identifican la base, sin acreditar licencias de distribución.
