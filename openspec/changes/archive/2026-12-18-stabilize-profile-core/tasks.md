# Tasks

## 1. Establecer la referencia

- [x] 1.1 Trazar en la revisión integrada las entradas de alta, importación, sincronización, restauración y confirmación del Coach hasta su escritura. Registrar propietario de la transacción, revisión, errores y pruebas existentes para cada ruta.
- [x] 1.2 Fijar antes de medir la matriz de comparación con RC.6 y la base integrada, escenarios, muestras y presupuestos del ADR 0003. Congelar una muestra sintética con dos perfiles, IDs coincidentes, cuenta con PUUID anterior, marcador con cero, cronología ausente, notas y turnos. Guardar huellas reproducibles de lecturas, exportaciones, relaciones y versiones. Ejecutar dos veces desde SQLite limpio.

## 2. Separar decisiones y escrituras

- [x] 2.1 Extraer las reglas de identidad y conservación de evidencia de la preparación de importación. Verificar reimportación compacta, cuenta ajena y cronología corregida con las pruebas de repositorio, procedencia e ingesta.
- [x] 2.2 Aislar preparación de referencias y lotes de perfil y conversación. Contrastar alta y actualización con importación v3 de 1.001 partidas y restauración v4 de 1.501. Inyectar un fallo de escritura y verificar rollback, reanudación y equivalencia con 1.2.
- [x] 2.3 Forzar carreras de importación con sincronización y de confirmación con edición de Plan. Probar caducidad, reintento y cambio de perfil, con un único efecto confirmado y conservación de citas históricas. Añadir regresiones para las intercalaciones descubiertas.

## 3. Verificar el conjunto

- [x] 3.1 Repetir el recorrido por la API y las vistas de perfil, Evolución y Coach. Ejecutar `npm run check:core`, build, E2E y `npm run benchmark:analytics -- --check` y `npm run benchmark:analytics -- --storage --check`. Comparar huellas, bytes, sentencias y latencia con la base y justificar cualquier diferencia.
- [x] 3.2 Revisar de forma independiente aislamiento y transacciones. Repetir la restauración y reapertura sin red en el candidato Windows con el mismo escenario v4. Registrar SHA, entorno, huellas y presupuesto observado antes de habilitar el cambio de interfaz.

## Referencia y protocolo

En `0021fbc`, las rutas de `web/lib/server/api.ts` resuelven propietario y perfil antes de delegar las operaciones sobre un perfil existente.

| Entrada | Publicación y conflictos | Pruebas en web/tests |
| --- | --- | --- |
| POST profiles | ProfilesRepository.create → Repository.importDocument con registro. Un batch incluye INSERT y datos, sin revisión previa. Rechaza cuenta duplicada. | profiles, backup-roundtrip |
| POST import | parseDocument → Repository.importDocument → publishIngestion. La guarda de ingestion_revision revierte el lote obsoleto. Relee hasta tres veces, sale con 409 al agotarse o propaga validación vigente. | repository, refresh, analysis-provenance |
| Riot | refresh.ts → Repository.publishIngestion. Comprueba revisión y, en pasos del trabajo, lease y reloj al escribir. Un conflicto impide publicar cursor y datos juntos y permite reintentar. | refresh |
| POST backup/segmented | restoreSegmentedProfile valida manifiesto y segmentos antes de transaction(write). Incluye los lotes de importDocument en la transacción exterior. Rechazo tardío revierte el conjunto. Una desconexión permite retomar por perfil y huella. | segmented-backup y experiments/large-backups/segmented-roundtrip.mjs |
| Confirmación | handleChatApi → ChatRepository.applyGoals. La guarda de propuesta y las revisiones de contexto y fuentes protegen el batch de Plan, título y propuestas. Un conflicto deja pendiente la propuesta. | chat, coach-references |

Antes de medir se fija una referencia común para RC.6 (`90cda8f`) y develop (`0021fbc`). `git diff --exit-code v2.0.0-rc.6 0021fbc -- desktop web experiments/large-backups` acredita igualdad de los árboles. Aplicar el mismo guion a referencia y candidato, dos ejecuciones independientes en SQLite limpio por versión, Node 22 x64. Comparar SHA-256 de JSON en orden de emisión, bytes y sentencias exactos para alta y actualización v3 (1001), restauración y repetición v4 (1501), rechazo tardío, reanudación, aislamiento y reapertura. Excluir generated_at de v3 y la lista de perfiles y updated_at de bootstrap por UUID y reloj. Registrar tiempos individuales de API como diagnóstico, sin inferir percentiles ni rendimiento de interfaz.

Para Windows x64 conservar el informe del workflow de copias del SHA revisado. El ADR 0003 exige antes de publicar apertura <3 s, reapertura <1,5 s, dashboard <500 ms, navegación y filtros <100 ms, CPU en reposo <1 %, RAM atribuible <200 MB y revisar fluidez. El ensayo del servicio mide memoria conjunta con cliente y duración de solicitudes. La interfaz y el paquete requieren medición separada.

## Verificación local

WSL2 x64 6.18.58.1, Ryzen 7 5700X3D, Node 22.23.4. Tras `npm run build`, ejecutar dos veces `node --experimental-transform-types experiments/large-backups/segmented-roundtrip.mjs` en cada árbol, usando el guion de `d5a7e56`. Las cinco huellas SHA-256 fijadas en el guion coinciden entre `0021fbc` y `29b0064`. La exportación v4 conserva sus 11.834.210 bytes al restaurar, repetir y reabrir. El servicio local y el cliente usan loopback con los transportes externos de Riot bloqueados y cero llamadas. La cuenta secundaria conserva su única partida sin recibir notas. Coinciden estado HTTP, bytes de entrada y salida, preparaciones, lotes y sentencias en las 29 solicitudes instrumentadas.

| Solicitud | Bytes entrada / salida | Preparadas / lotes / sentencias en lotes | Base ms | Candidato ms |
| --- | --- | --- | --- | --- |
| Alta v3 | 6529776 / 311 | 2013 / 1 / 2007 | 652, 655 | 785, 784 |
| Actualización v3 por PUUID anterior | 6529729 / 42 | 2015 / 1 / 2007 | 611, 552 | 575, 596 |
| Reanudación v4 | 9839449 / 42 | 3154 / 13 / 3075 | 1375, 1384 | 1557, 1704 |
| Repetición v4 | 11834210 / 42 | 3162 / 15 / 3074 | 1670, 1681 | 1748, 1811 |
| Bootstrap tras reapertura | 0 / 11828067 | 13 / 0 / 0 | 134, 160 | 150, 145 |

Las primeras muestras del candidato coinciden con la verificación web en paralelo. Se observa mayor duración en alta y restauración. Dos muestras con carga distinta no permiten atribuir causalidad.

La revisión independiente de `0021fbc..fc57308` y la prueba de confirmación incorporada en `29b0064` no encontró regresiones de propiedad, relectura, orden ni atomicidad. La prueba de Plan exige dos respuestas simultáneas iguales, repetición posterior y exactamente dos objetivos del único plan. Se conservan las carreras de edición, cambio de perfil, caducidad de lease, ingesta en ambas direcciones y referencias históricas de chat, refresh y analysis-provenance. La inyección de fallo en la sentencia 26 de backup-roundtrip y la interrupción de transaction.test.mjs cubren rollback de lote y transacción exterior.

Dos ejecuciones adicionales de `29b0064` tras finalizar check:core conservaron las cinco huellas, bytes y sentencias. Alta 634 y 700 ms, reanudación 1527 y 1400 ms y repetición 1780 y 1963 ms. El alta se aproxima a la referencia. La repetición sigue por encima en estas muestras con Playwright en curso. No se añadió SQL ni otro recorrido de partidas. Conservar esta variación como límite de la comparación de latencia.

En ese SHA pasaron check:core (269 web y 5 de repositorio), build, benchmark:analytics -- --check y --storage --check (3 calentamientos y 21 repeticiones) y spec:check (22 elementos vigentes y 25 archivados). El resultado de Windows se comprobará en la PR de implementación antes de abrir el cambio de interfaz.

Las 30 pruebas E2E de Chromium pasaron sobre el build de `29b0064`, incluidas selección de cuenta, Plan en Evolución, eventos históricos y recuperación de foco.

## Candidato Windows

[PR #49](https://github.com/Goumes/riot_soloq_analyzer/pull/49), cabeza `98156ef`. [Windows x64 10.0.26100, Node 22.24.0, merge de prueba a835c64](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50373635061/job/155406739117). Las cinco huellas y los campos de volumen y SQL de las 29 solicitudes coinciden con la base. Restauración reanudada en 2428 ms y repetición en 4269 ms. Tras cerrar y abrir el servicio, bootstrap en 189 ms, exportación v4 idéntica (SHA-256 `d4cee8f18cdd6bf12735714e7e2511e3f63c3cc7e462905cf7999c8b29de2059`) y cero llamadas a transportes externos. El máximo conjunto de servicio y cliente sintético fue 415960 KiB. Una muestra de API y el pico combinado no acreditan el presupuesto de arranque, memoria atribuible ni fluidez de la aplicación instalada. Mantener la medición del ADR 0003 antes de publicar.

La primera ejecución de CI señaló formato en backup.ts y repository.ts. Se comprobó que `98156ef` coincide con aplicar Prettier a `29b0064`. En el primer intento de web sobre ese candidato, ux.spec.ts:432 agotó 5 s esperando «Cambios guardados». La prueba había pasado localmente.

Pasó al repetir el job web sin modificaciones en [CI](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50373635071). Integración `43f5aee` verificada por avance rápido y árbol idéntico al candidato `98156ef`.
