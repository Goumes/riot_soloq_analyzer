# Comparación de recorridos técnicos · tarea 2.2

Corte del 18 de diciembre de 2026. La [matriz previa](../../../../docs/audit/strategic-evidence.md) fija las referencias. Base de servicio `0021fbc`, con el mismo código de producto que RC.6 (`90cda8f`). Candidato `707660f`, idéntico a `3704f15` salvo documentación. Los resultados se atribuyen al SHA realmente ejecutado. Los datos son sintéticos.

| Subtarea | Estado | Criterio de salida |
|---|---|---|
| A · Rendimiento | Verificada en local | Contrastar agregado, arranque de datos, copia y paquete del Coach con la misma muestra. Separar costes de la aplicación instalada. |
| B · Copias | Verificada en local | Cotejar huellas, contadores, aislamiento y recuperación. |
| C · Migraciones | Verificada en local | Comparar migración de datos, reapertura y rechazo de estados incompatibles. |
| D · CI | En curso | Vincular informes y contrastar jobs aplicables, omitidos y tiempos. |
| E · Dependencias y licencias | Pendiente | Comprobar cambios y cobertura del inventario frente al paquete Windows. |
| F · Coach | Pendiente | Comparar los cinco casos del corpus y el contrato del puente. Distinguir resultados de modelo y controles automatizados. |

La tarea 1.1 está completada. 2.1 espera una sesión interactiva Windows. 2.2 está en curso. 2.3 sigue pendiente de dos compilaciones y prueba del instalador. 2.4 espera seguimiento voluntario tras track-training-outcomes. 3.1 espera el cierre de los cambios indicados por el roadmap.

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
