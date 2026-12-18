# Tasks

## 1. Establecer la referencia

- [x] 1.1 Trazar en la revisión integrada las entradas de alta, importación, sincronización, restauración y confirmación del Coach hasta su escritura. Registrar propietario de la transacción, revisión, errores y pruebas existentes para cada ruta.
- [x] 1.2 Fijar antes de medir la matriz de comparación con RC.6 y la base integrada, escenarios, muestras y presupuestos del ADR 0003. Congelar una muestra sintética con dos perfiles, IDs coincidentes, cuenta con PUUID anterior, marcador con cero, cronología ausente, notas y turnos. Guardar huellas reproducibles de lecturas, exportaciones, relaciones y versiones. Ejecutar dos veces desde SQLite limpio.

## 2. Separar decisiones y escrituras

- [ ] 2.1 Extraer las reglas de identidad y conservación de evidencia de la preparación de importación. Verificar reimportación compacta, cuenta ajena y cronología corregida con las pruebas de repositorio, procedencia e ingesta.
- [ ] 2.2 Aislar preparación de referencias y lotes de perfil y conversación. Contrastar alta y actualización con importación v3 de 1.001 partidas y restauración v4 de 1.501. Inyectar un fallo de escritura y verificar rollback, reanudación y equivalencia con 1.2.
- [ ] 2.3 Forzar carreras de importación con sincronización y de confirmación con edición de Plan. Probar caducidad, reintento y cambio de perfil, con un único efecto confirmado y conservación de citas históricas. Añadir regresiones para las intercalaciones descubiertas.

## 3. Verificar el conjunto

- [ ] 3.1 Repetir el recorrido por la API y las vistas de perfil, Evolución y Coach. Ejecutar `npm run check:core`, build, E2E y `npm run benchmark:analytics -- --check` y `npm run benchmark:analytics -- --storage --check`. Comparar huellas, bytes, sentencias y latencia con la base y justificar cualquier diferencia.
- [ ] 3.2 Revisar de forma independiente aislamiento y transacciones. Repetir la restauración y reapertura sin red en el candidato Windows con el mismo escenario v4. Registrar SHA, entorno, huellas y presupuesto observado antes de habilitar el cambio de interfaz.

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
