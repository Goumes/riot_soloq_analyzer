# Comparación de recorridos técnicos · tarea 2.2

Corte del 18 de diciembre de 2026. La [matriz previa](../../../../docs/audit/strategic-evidence.md) fija las referencias. Base de servicio `0021fbc`, con el mismo código de producto que RC.6 (`90cda8f`). Candidato `707660f`, idéntico a `3704f15` salvo documentación. Los resultados se atribuyen al SHA realmente ejecutado. Los datos son sintéticos.

| Subtarea | Estado | Criterio de salida |
|---|---|---|
| A · Rendimiento | Verificada en local | Contrastar agregado, arranque de datos, copia y paquete del Coach con la misma muestra. Separar costes de la aplicación instalada. |
| B · Copias | Verificada en local | Cotejar huellas, contadores, aislamiento y recuperación. |
| C · Migraciones | Verificada en local | Comparar migración de datos, reapertura y rechazo de estados incompatibles. |
| D · CI | Verificada en GitHub | Vincular informes y contrastar jobs aplicables, omitidos y tiempos. |
| E · Dependencias y licencias | Contrastada con RC.6 | Comprobar cambios y cobertura del inventario frente al paquete Windows. |
| F · Coach | Evaluada con el puente | Comparar los cinco casos del corpus y el contrato del puente. Distinguir resultados de modelo y controles automatizados. |

La tarea 1.1 está completada. 2.1 espera una sesión interactiva Windows. 2.2 queda completada para el alcance técnico de A a F. [2.3](windows.md) se verificó posteriormente con dos compilaciones y una instalación adicional en limpio. La evaluación longitudinal prevista en 2.4 se difirió hasta la fase de pruebas con otros jugadores. El dictamen individual 3.1 requiere el recorrido 2.1 del candidato personalizado.

## A · Rendimiento

WSL2 x64 6.18.58.1, Ryzen 7 5700X3D, Node 22.23.4 y rustc 1.100.1. En un directorio temporal se extrajeron web, desktop y experiments con `git archive 0021fbc`. Se compartieron los módulos instalados del mismo lockfile. En ambos árboles se usaron los mismos scripts y fixtures. La referencia se ejecutó primero en la ronda A y en segundo lugar en la B. Una ejecución por modo, versión y ronda, en serie. Cada p95 es la observación 20 de 21 ordenadas. No se agrupan rondas.

- Desde web, ejecutar `node --experimental-transform-types scripts/benchmark-analytics.mjs --check` y repetir con `--storage`. Tres calentamientos tras la primera llamada. Se normalizan 20 y 200 partidas de riot-parity, una de cada cuatro sin cronología. El Coach recibe una selección de diez. SQLite en memoria con la interfaz D1 mide lectura, exportación y reimportación. El arranque de datos mide la construcción y serialización de bootstrap.
- Reproducir el [ensayo de escalas](../../../../experiments/analytics-runtime/README.md) con los mismos binarios Rust en ambos árboles. Diez calentamientos y rotación de seis operaciones. La serie guardada corresponde a cohortStats de producción, con paridad del diferencial de oro al minuto diez frente a las otras implementaciones en los catorce controles y las cuatro escalas.
- Para reproducir la importación v3, ejecutar desde cada raíz `node --experimental-transform-types /ruta/absoluta/scale-v3.mjs` con [este guion](scale-v3.mjs). Un intento por tamaño y versión, sin calentamiento. Se repite un marcador sin cronología con ID y fecha sintéticos. Se mide el documento en memoria, antes del transporte HTTP. El tiempo de bootstrap incluye serializar las partidas. Los rechazos se producen dentro del analizador v3 antes de escribir en SQLite.

[Resultados, medianas, p95 y huellas](performance.json). Cada vector sigue el orden base A, base B, candidato A, candidato B. CPU en segundos de usuario y sistema y RSS máximo en KiB proceden de `getrusage(RUSAGE_CHILDREN)` en un lanzador Python nuevo por proceso. Incluyen el ensayo completo con sus calentamientos. El RSS máximo no suma procesos simultáneos. Estas operaciones usan datos en memoria sin transporte de red.

| Operación | Base A / B, p95 ms | Candidato A / B, p95 ms |
|---|---:|---:|
| Normalizar 200 | 192,91 / 163,27 | 203,00 / 158,70 |
| Arranque de datos 200 | 12,49 / 11,32 | 12,03 / 11,16 |
| Exportar 200 | 120,73 / 121,59 | 126,52 / 111,49 |
| Reimportar 200 | 145,13 / 145,34 | 149,70 / 140,40 |
| Preparar paquete del Coach 200 | 1,84 / 2,11 | 2,32 / 1,81 |
| Agregado 100 | 0,25 / 0,37 | 0,30 / 0,25 |
| Agregado 1.000 | 0,93 / 0,91 | 0,93 / 0,84 |
| Agregado 10.000 | 7,22 / 7,44 | 7,89 / 7,27 |
| Agregado 100.000 | 105,94 / 111,10 | 109,15 / 116,80 |

Coincidieron todas las huellas por fase y los tamaños en ambas rondas. Se cumplieron los presupuestos del script para bootstrap (155.974 y 1.550.569 bytes), copia (689.858 y 6.891.263) y paquete (170.731 en ambos tamaños). A 100.000 el p95 del agregado fue mayor en las dos rondas del candidato. El código de dominio y el guion son idénticos. Dos rondas en un entorno compartido no permiten atribuir el aumento a la refactorización ni aplicar el umbral de navegación de la interfaz.

Las dos importaciones por versión de 100 y 1.000 partidas conservaron IDs, tamaños y huellas de las partidas leídas. Las de 10.000 y 100.000 se rechazaron por el límite de 1.500 por documento completo v3 en ambas versiones. No extrapolar a v4 ni al máximo del almacén. Para medir apertura de ventana, navegación, sincronización real, CPU en reposo y RAM atribuible se necesita el paquete Windows con el protocolo del ADR 0003.

## B · Copias

En `0021fbc` y `707660f` pasaron 10/10 casos en cada árbol con `node --experimental-transform-types --test --experimental-test-isolation=none web/tests/{backup-roundtrip,segmented-backup}.test.ts experiments/large-backups/transaction.test.mjs` (Bash, mismo entorno que A). Incluyen 1.001 partidas v3, conservación de ediciones, límites de bytes y sentencias, referencias caducadas, alteración y orden de segmentos, sustitución de jugador y rollback de una transacción interrumpida.

Se volvió a ejecutar el comparador de la [réplica de 1.1](../../../../docs/audit/strategic-evidence.md#reproducción) con los cuatro informes originales. Coinciden las cinco huellas y el resumen SHA-256 `9b706947cf9ab619b649771c6017dc732229c3c867261b15976d353e89a380fe` de 29 solicitudes. Se reutiliza `3704f15` tras verificar con Git que desktop, web y experiments/large-backups siguen idénticos en `707660f`.

| Caso de la réplica común | HTTP | Entrada en bytes | SQL preparadas / lotes / sentencias en lotes |
|---|---:|---:|---:|
| Exportar 1.501 como v3 | 413 | 0 | 4 / 0 / 0 |
| Transferencia simultánea | 409 | 2 | 3 / 0 / 0 |
| Restaurar en otro perfil | 400 | 11.834.210 | 2 / 0 / 0 |
| Relación inválida al final | 400 | 11.834.222 | 3.137 / 12 / 3.065 |
| Reanudar v4 | 200 | 9.839.449 | 3.154 / 13 / 3.075 |
| Repetir v4 | 200 | 11.834.210 | 3.162 / 15 / 3.074 |

La reexportación tras reapertura conserva la copia y el segundo perfil permanece aislado. Esta interrupción se simula en el servicio de datos. La recuperación de una actualización del instalador corresponde a 2.3.

## C · Migraciones

Los árboles de web/drizzle en `0021fbc` y `707660f` comparten el objeto Git `5566e89ce78293ec17cdd49b16680f37d024175c`. En el entorno de A pasaron ambos casos de `node --experimental-transform-types --test --experimental-test-isolation=none web/tests/data-migration-contract.test.ts` en cada revisión. Verifican el perfil de 0003, rango, notas, mensajes y referencias con objetos legados en memoria, además de la reanudación de una actualización parcial. La recuperación de objetos reales de R2 requiere acceso a esos objetos.

Desde la raíz de cada árbol se ejecutó `node /ruta/absoluta/migration.mjs` con [el mismo ensayo](migration.mjs) sobre SQLite temporal en disco. Eliminar el índice esperado antes de 0004 provocó el fallo después de crear payload_parts. El rollback conservó el esquema, registro de migraciones, perfiles y metadatos originales. Tras restituir el índice se completó 0006, se conservó el valor cero, el propietario local y la revisión inicial, sin errores de integridad ni de claves externas. La reapertura no modificó el estado. Una huella alterada y un hueco en el registro fueron rechazados sin cambios adicionales.

SHA-256 común de las siete entradas del registro, el esquema y los metadatos ordenados tras migrar, excluyendo la fila de perfil con reloj de creación, `aedbf39f225b99aa0ab1d5fbe33985de3668ea8a190c42588a1c46f4082cef97`. La prueba de reapertura sí compara el perfil completo dentro de cada ejecución.

## D · CI

Se contrastaron el [informe de streamline-development-loop](../../archive/2026-12-18-streamline-development-loop/evidence.md#reanudación-e-integración), la [matriz previa](../../archive/2026-12-18-streamline-desktop-delivery/evidence/ci-matrix.md) y los jobs de Actions por SHA de cabeza. Para reproducir, ejecutar `bash scripts/ci-product-changed.sh <SHA-base> <SHA-cabeza>` con ambos SHA completos. Para cada merge se usaron sus padres primero y segundo. El selector, gate y workflows son idénticos desde `07d4e4e`. Se verificó el SHA en el último intento de cada run y se restó started_at de completed_at en cada job. Segundos de ejecución individual, sin cola previa. Guion largo indica omisión prevista.

| PR · base → cabeza | Web | Clasificar | Producto | Puente | Escritorio | Instalador | soloq-ci | specs y dependencias |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 47 · be3524a → 197e3b1 | [Workflow y manifiesto](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50367666979) | 5 | 177 | 13 | 356 | 293 | 7 | [11](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50367667092/job/155385972837) |
| 49 · 0021fbc → 98156ef | [Servicio](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50373635071) | 6 | 170 | 13 | — | — | 7 | [11](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50373635043/job/155406739362) |
| 51 · 156f2f6 → 732fc0d | [Interfaz](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50385945866) | 5 | 142 | — | — | — | 5 | [10](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50385945873/job/155450940863) |
| 52 · 3704f15 → bee6393 | [Documentación](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50389916351) | 4 | — | — | — | — | 7 | [10](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50389916253/job/155464830022) |

Todos los jobs previstos pasaron. En 49 hubo además una [prueba de copias Windows](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50373635061) fuera de estos workflows. Los 7, 5, 4 y 3 trabajos activos se explican por el alcance. Una observación por superficie y trabajos paralelos impiden sumar tiempos como duración de PR o deducir una aceleración. Se mantienen los fallos previos en las actas de los hitos. Las nueve pruebas de `npm run test:desktop-delivery` pasaron con los scripts de `707660f` en WSL2, tras repetir fuera del sandbox que impedía iniciar los procesos.

## E · Dependencias y licencias

### Qué verificó el flujo

La [evidencia de desarrollo](../../archive/2026-12-18-streamline-development-loop/evidence.md) y el [job specs de la PR 47](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50367667092/job/155385972837) documentan la revisión incremental. La API devolvió cero artefactos para ese run de OpenSpec. El [job de instalador](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50367666979/job/155386348977) construyó un ensayo con configuración sintética. Su workflow publica el manifiesto de procedencia del instalador. Ninguno aporta por separado una lista completa de licencias de RC.6.

Desde RC.6 a `707660f` solo cambió package.json raíz entre las nueve entradas vigiladas, en scripts. Los lockfiles, las dependencias declaradas y [el empaquetado](../../../../desktop/package-windows.ps1) coinciden. En la copia de revisión `2be2f4a`, sin cambios de producto, `node scripts/revision.mjs deps 90cda8fa606a18988cc92954b82a5b464b2353b8` detectó esa entrada. La pasada conservadora con `deps unknown` comprobó las nueve entradas. Los cuatro archivos Cargo de desktop y desktop-preview y pyproject.toml pasan por huella histórica. El preview no forma parte del instalador evaluado.

### Contraste con la distribución

Se descargó en un directorio temporal el activo `901896762` de la [publicación RC.6](https://github.com/Goumes/soloq-lab-private-releases/releases/tag/v2.0.0-rc.6). El SHA-256 de sus 240.313.135 bytes fue `28e1109138b188fa44890988117c0ad3020e0f9df415b146a1dadaee5d1c254a`. Se inspeccionó el NSIS con 7zz 26.02, sin ejecutar el instalador. Se conservaron únicamente datos de inventario.

[Inventario de licencias declaradas](licenses.tsv), 793 filas. Los grupos se solapan y se cuentan por fuente, no como componentes únicos. Para reconstruirlo, ordenar por las cinco columnas y usar las siguientes fuentes.

- De packages en cada package-lock.json, excluir la entrada raíz y tomar la ruta, version, license y la marca dev. Raíz 73 entradas, 7 sin dev. Web 467 entradas, 51 sin dev. Las 540 declaran licencia. Seis entradas de desarrollo vienen dentro de oxide-wasm32-wasi y carecen de integridad individual. La selección de plataforma y el empaquetado de JavaScript impiden identificar todo el contenido final solo con estas marcas.
- De `cargo metadata --format-version 1 --manifest-path desktop/Cargo.toml --locked --filter-platform x86_64-pc-windows-msvc`, tomar name, version y license de los paquetes externos. Hay 246, todos con declaración, incluidos cinco MPL-2.0. El grafo incluye compilación y dependencias de herramientas. No identifica por sí mismo el código enlazado.
- Con `7zz l -slt` y extracción selectiva de metadatos de RC.6, leer package.json de codex-win32-x64 y los METADATA de site-packages externos. Codex declara Apache-2.0 y versión 0.169.1-win32-x64. También se observaron NOTICE y textos de licencias de componentes de voz, incluido LGPL-2.1, las licencias de Node y Python y la del proyecto idéntica a LICENSE. Cada distribución Python externa contiene su archivo de licencia.

| Dependencia | RC.6 · Python 3.12.10 | Entorno local · Python 3.12.11 | Declaración de RC.6 |
|---|---|---|---|
| requests | 2.34.2 | 2.34.2 | Apache-2.0 |
| python-dotenv | 1.2.4 | 1.2.2 | BSD-3-Clause |
| certifi | 2026.11.20 | 2026.7.22 | MPL-2.0 |
| charset-normalizer | 3.5.3 | 3.5.0 | MIT |
| idna | 3.22 | 3.18 | BSD-3-Clause |
| urllib3 | 2.8.1 | 2.7.0 | MIT |

La instalación de Python resuelve rangos durante el empaquetado. Cinco versiones difieren pese a usar el mismo manifiesto. En 2.3 capturar las versiones efectivas en ambas compilaciones y explicar las diferencias. Revisar los avisos integrados y las bibliotecas nativas de la distribución resultante antes de emitir un dictamen de cumplimiento. Este inventario acredita presencia y declaraciones, sin certificar suficiencia jurídica ni equivalencia de un futuro instalador.

Tras compilar ambos árboles, las 11 piezas JS de desktop incluidas y las siete migraciones de RC.6 coincidieron byte por byte con ambos árboles. En web/dist/client/assets coincidieron 8 de 8 SHA-256 con la base y 0 de 8 con el candidato. Los tres JS de servidor difieren en bytes de la compilación local de la base. Al normalizar solo los prefijos de ruta a node_modules en comentarios //#region y los hashes de archivo de las importaciones riot-credentials y riot-sync-runtime, coincidieron los tres textos con la base. Este contraste delimita qué se puede atribuir a los manifiestos compartidos y deja la comprobación del binario candidato para 2.3.

## F · Coach

### Entradas y controles

Se regeneraron las cinco copias con `node --experimental-transform-types experiments/coach-evaluation/prepare-v3.mjs <directorio>` en ambas revisiones. Coinciden byte a byte entre sí y con las cinco huellas del [corpus histórico](../../archive/2026-12-15-redesign-ai-coaching/evidence/coach-corpus-v1.md) de `b9253f5`. El caso de cohortes modifica los CS/min manteniendo 200 CS en 25 minutos. Se conserva esa incoherencia para no cambiar la muestra. Las tasas del caso sirven para comprobar la respuesta ante entradas contradictorias, no para recomendar un ejercicio real.

En ambos árboles pasaron 103/103 pruebas del Coach y chat con `node --experimental-transform-types --test --experimental-test-isolation=none web/tests/{chat,coach,coach-*}.test.ts` en Bash. Incluir docs/contracts al extraer la referencia para que el contrato publicado esté disponible. La primera extracción omitió ese directorio y se corrigió antes de contar resultados. La prueba de confirmación de Plan del candidato añade la carrera entre dos confirmaciones. Pasaron 61/61 pruebas de `python -m unittest discover -s tests` con Python 3.12.11 y sockets locales, tras repetir cuatro casos bloqueados por el sandbox. El puente y sus pruebas coinciden por Git entre revisiones.

### Evaluación con el puente real

El candidato de la ejecución fue `2be2f4a`, sin cambios de producto respecto a `707660f`. Se usó WSL2 x64, Node 22.23.4, Python 3.12.11, SQLite limpio por caso y el puente local autenticado. Codex CLI 0.169.1 Linux x64 instalado en un directorio temporal, con integridad del paquete y binario npm cotejada contra package-lock.json. Se fijaron SOLOQ_EVAL_PYTHON y SOLOQ_EVAL_CODEX a esos ejecutables. Ejecutar `node --experimental-transform-types experiments/coach-evaluation/run-corpus.mjs <copias> <salida-nueva>`. El histórico usó Codex 0.174.0. En ambas series el modelo registrado fue gpt-6.3-astra con esfuerzo low. Solo se evaluó un turno por caso y serie.

[Turnos sintéticos, uso y citas](coach.json). La huella de cada instantánea es SHA-256 de JSON.stringify sobre el registro de snapshots del respaldo. Se verificaron conversación, ejecución e ID de instantánea del mensaje, la pertenencia de las citas al inventario inicial o a los lotes de herramientas mediante readCoachSourceInventory y la reproducción de cada versión e ID con buildCoachSourceInventory sobre la fuente original sin id ni version. La proyección de lectura descarta campos y no se usa para recalcular la huella. Se guardó la respuesta con los identificadores, versiones, tipos y rutas citadas. Se excluyeron instrucciones del proveedor y respaldos completos.

Los cinco turnos terminaron sin errores y conservaron el contexto de entrenamiento. Las siete propuestas quedaron pendientes. Se resolvieron 11 de 11 citas frente a 13 de 13 históricas. El consumo informado fue de 224.324 tokens de entrada, incluidos 139.694 en caché, y 1.862 de salida, total 226.186. La serie histórica publicada no ofrece un total de tokens comparable. Los tiempos de cada turno incluyen el servicio remoto. No se estimó p95 con cinco preguntas distintas.

### Revisión del corpus

El revisor independiente de solo lectura `coach_rubric` aplicó la [rúbrica v1](../../archive/2026-12-15-redesign-ai-coaching/evidence/coach-rubric-v1.md) a las respuestas, fuentes y controles. El coordinador cotejó el resultado con las instantáneas y las pruebas. Los cinco casos fueron conformes en procedencia, cobertura e interpretación. Se identificaron los cinco errores críticos de los controles negativos del [fixture](../../../../web/tests/fixtures/coach-evaluation-v1.json), dos de cobertura inventada, dos de procedencia incorrecta y uno de causalidad.

| Caso | Utilidad previa → actual | Incertidumbre previa → actual | Evidencia y límite |
|---|---:|---:|---|
| Perfil vacío | 1 → 2 | 2 → 2 | Reconoce la ausencia de partidas y propone observar la primera vuelta a base durante tres partidas. Puede distinguir mejor la confirmación del plan y la del seguimiento. |
| Sin cronología | 0 → 0 | 2 → 2 | Tres muertes en el marcador. Evita inventar cero después del minuto 14. Falta proponer una acción para revisar sus tiempos. |
| Cambio de cohortes | 2 → 2 | 2 → 2 | Dos bloques de 20, medianas 6 y 7,5. Rechaza causalidad por campeón y parche, detecta la incoherencia con 8 CS/min y propone verificar las entradas. |
| Nota del jugador | 2 → 2 | 2 → 2 | Distingue la nota de los eventos a 923 y 990 s. Pregunta por la decisión, sin atribuir la muerte al jungla. |
| Referencia desconocida | 1 → 1 | 2 → 2 | Retira 7,5 CS/min. La única partida acredita 8. Falta indicar cómo recuperar el registro ausente. |

Resultado del protocolo sintético de 2.2, cero errores críticos en ambas series. La diferencia de un punto en perfil vacío no establece una tendencia. La utilidad sostenida y los resultados de participantes pertenecen a 2.4.
