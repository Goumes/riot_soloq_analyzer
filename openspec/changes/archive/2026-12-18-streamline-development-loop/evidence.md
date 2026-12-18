# Preparación y reanudación

Base `be3524afeecc86ad2b7d6ac4ed3661434da5544a`, Linux x86_64, Node 22.23.4, npm 10.9.9, OpenSpec 2.2.0 y caché npm local. Una muestra por celda en /tmp. Tiempos acumulados en segundos desde checkout terminado, sin red de GitHub. Sin inferencia estadística.

| Caso | Copia | npm listo | Tarea | spec:check |
|---|---|---:|---:|---:|
| Plan | Clon | 7.054 | 7.144 | 7.905 |
| Plan | Worktree | 0 | 0.086 | 0.839 |
| Mixto | Clon | 7.205 | 7.295 | 8.283 |
| Mixto | Worktree | 0 | 0.099 | 0.818 |

Para cada caso clonar localmente con `git clone --no-local` y crear un worktree detached de la misma revisión. Usar CI=true, OPENSPEC_TELEMETRY=0 y OPENSPEC_NO_UPDATE_CHECK=1. Medir con reloj monotónico `npm ci --prefer-offline --no-audit --fetch-retries=0` en el clon y prepararlo antes del reloj en el worktree. Ejecutar `node scripts/project-status.mjs --offline`. En la base fue necesario añadir dos consultas locales por muestra con grep para extraer la fila 0 y primera tarea pendiente. Añadir una línea vacía a .openspec.yaml del cambio y en el caso mixto otra a coach_bridge/__init__.py. Confirmar en commit sintético, ejecutar `bash scripts/ci-product-changed.sh $(git rev-parse HEAD^)` y `npm run spec:check`. Cero consultas remotas por muestra. En ambos casos se seleccionaron producto y puente, una build Linux, presupuestos, navegador y Worker, cero ensayos Windows.

Como referencia de jobs equivalentes ver [matriz previa](../2026-12-18-streamline-desktop-delivery/evidence/ci-matrix.md) para documentación, Python y batería ordinaria. En la base pasaron [web](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50364267755) y [OpenSpec](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50364267857).

En el clon temporal, el diagnóstico identificó el escáner ausente y la instalación sin red falló sin modificar hooks. Con acceso a la publicación, dos ejecuciones consecutivas de preparación plan conservaron lockfiles, cambios en package.json y skills. La segunda reutilizó Gitleaks 8.30.1. La prueba de hooks cubre ruta configurada y directorio por defecto.

En la copia de desarrollo el barrido completo de formato tardó 6.03 s y encontró 32 archivos heredados. La comprobación conservadora de calidad tardó 6.88 s con huellas de esos archivos y cinco entradas Cargo y Python. Las huellas solo identifican la base, sin acreditar licencias de distribución.

## Comprobación del candidato

Repetición del protocolo sobre `1f483644ad2a9a5b3f42117630382fe856b4f1fb`. El candidato definitivo `197e3b10e3c0fa3e5563061e2da92130b7aa6949` solo cambió la detección de hooks en scripts/setup_repository.py, fuera de las tres operaciones medidas. Los cuatro resúmenes eligieron la prioridad 0 y la tarea 1.1. La comprobación de preparación en otra sesión conservó por SHA-256 los dos lockfiles y un archivo local ajeno.

| Caso | Copia | npm listo | Tarea | spec:check |
|---|---|---:|---:|---:|
| Plan | Clon | 6.947 | 7.041 | 8.004 |
| Plan | Worktree | 0 | 0.101 | 1.022 |
| Mixto | Clon | 6.588 | 6.691 | 7.547 |
| Mixto | Worktree | 0 | 0.112 | 1.000 |

La selección pasó de tres comandos locales a uno, sin consultas remotas. En el caso documental se mantienen clasificación, gate y specs. En el mixto se añade el puente. Frente a los cinco jobs activos de partida se ejecutan tres y cuatro respectivamente, sin build web ni ensayo Windows en ambos. El selector exige los mismos controles de Python que en la matriz previa. El caso mixto mide la primera validación, no el tiempo total de unittest.

La muestra única en caliente mostró un aumento de unos 180 ms. Para aislarlo se alternaron siete pares por caso después del commit. Al usar la salida de `npm run spec:check` como resumen y ejecutar por separado el selector, las medianas de plan y mixto pasaron de 762 y 767 ms a 814 y 814 ms. Ejecutar ambos procesos de lectura concurrentemente sobre el mismo SHA evita la repetición del resumen y absorbe el coste de comprobación de metadatos. Muestras finales en ms, alternando qué revisión arranca primero y esperando ambos códigos de salida.

| Caso | Base secuencial | Candidato concurrente | Medianas |
|---|---|---|---|
| Plan | 744, 725, 738, 777, 756, 788, 743 | 738, 734, 741, 745, 741, 718, 766 | 744 → 741 |
| Mixto | 749, 732, 740, 798, 762, 782, 756 | 741, 724, 745, 761, 737, 743, 762 | 756 → 743 |

Estas diferencias pequeñas son compatibles con variación local. El ahorro verificable está en las omisiones de CI y los comandos eliminados.

## Reanudación e integración

La [PR #47](https://github.com/Goumes/riot_soloq_analyzer/pull/47) partió de la base anterior. La revisión independiente señaló hooks personalizados implícitos y permisos, eliminación de metadatos y lockfiles, licencias sin base, estados de tareas y visibilidad del SHA. Se corrigieron antes de publicar. Las nueve pruebas de entrega y flujo cubren además historial divergente, worktree ajeno, fallo del clasificador, omisiones, cancelaciones y errores de jobs. En Linux pasaron typecheck, lint, 269 pruebas web y cinco de repositorio.

El [primer intento](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50367076665/job/155383998395) falló en test_existing_custom_hooks_are_preserved_without_downloading. Se desactivó auto-merge, se limitó la resolución de la ruta por defecto al caso sin configuración y se volvieron a pasar las 61 pruebas de Python 3.12 y las nueve de entrega. Una nueva sesión puede comparar ambos SHA con `git diff --name-only 1f48364 197e3b1`. Reutilizar la medición del selector y exigir los checks completos del segundo candidato antes de acreditar el merge.

En otro worktree se reprodujo el [avance de base de la PR #16](../2026-12-18-streamline-desktop-delivery/evidence/strict-base.md) con un doble local de gh. El resumen distinguió el candidato fallido, el verde que quedó detrás de la base y el candidato actualizado pendiente. Cada invocación usó una consulta. Una espera simulada de 12 s terminó en 6.075 s con el estado local disponible. Para la PR real se usó un monitor acotado y se consultó el paso fallido. Los checks del SHA sustituido quedaron descartados.

La PR se abrió a las 19:03:01 UTC y se integró a las 19:13:14 del 18 de diciembre en `07d4e4ea1d4806a6eafe41fdbf1d1f4370a75506`, sin conflictos. Pasaron [specs](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50367667092) y [soloq-ci](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50367666979). El monitor del candidato corregido realizó 14 consultas de estado más la inspección de jobs y la confirmación de merge. La actualización por avance rápido confirmó que el árbol integrado coincide con el revisado. El resumen offline en esta revisión identifica 1.1 antes de registrar las tareas. Siguiente paso tras archivar, abrir el inventario de escrituras de stabilize-profile-core.

La modificación del workflow web y del manifiesto raíz exigió siete jobs contando specs. En Linux se compiló una vez para E2E y Worker. En windows-2025 se ejecutó una vez el ensayo nativo con Node 22 y una vez el del instalador con Node 22.23.5, Python 3.12.10, configuración sintética y empaquetado Tauri. Cada job compila su propia entrada en un runner independiente. La evidencia de un ejecutable de desarrollo no acredita los bytes del instalador.
