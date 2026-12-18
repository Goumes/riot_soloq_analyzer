# Tasks

## 1. Establecer la referencia

- [ ] 1.1 Trazar en la revisión integrada las entradas de alta, importación, sincronización, restauración y confirmación del Coach hasta su escritura. Registrar propietario de la transacción, revisión, errores y pruebas existentes para cada ruta.
- [ ] 1.2 Fijar antes de medir la matriz de comparación con RC.6 y la base integrada, escenarios, muestras y presupuestos del ADR 0003. Congelar una muestra sintética con dos perfiles, IDs coincidentes, cuenta con PUUID anterior, marcador con cero, cronología ausente, notas y turnos. Guardar huellas reproducibles de lecturas, exportaciones, relaciones y versiones. Ejecutar dos veces desde SQLite limpio.

## 2. Separar decisiones y escrituras

- [ ] 2.1 Extraer las reglas de identidad y conservación de evidencia de la preparación de importación. Verificar reimportación compacta, cuenta ajena y cronología corregida con las pruebas de repositorio, procedencia e ingesta.
- [ ] 2.2 Aislar preparación de referencias y lotes de perfil y conversación. Contrastar alta y actualización con importación v3 de 1.001 partidas y restauración v4 de 1.501. Inyectar un fallo de escritura y verificar rollback, reanudación y equivalencia con 1.2.
- [ ] 2.3 Forzar carreras de importación con sincronización y de confirmación con edición de Plan. Probar caducidad, reintento y cambio de perfil, con un único efecto confirmado y conservación de citas históricas. Añadir regresiones para las intercalaciones descubiertas.

## 3. Verificar el conjunto

- [ ] 3.1 Repetir el recorrido por la API y las vistas de perfil, Evolución y Coach. Ejecutar `npm run check:core`, build, E2E y `npm run benchmark:analytics -- --check` y `npm run benchmark:analytics -- --storage --check`. Comparar huellas, bytes, sentencias y latencia con la base y justificar cualquier diferencia.
- [ ] 3.2 Revisar de forma independiente aislamiento y transacciones. Repetir la restauración y reapertura sin red en el candidato Windows con el mismo escenario v4. Registrar SHA, entorno, huellas y presupuesto observado antes de habilitar el cambio de interfaz.
