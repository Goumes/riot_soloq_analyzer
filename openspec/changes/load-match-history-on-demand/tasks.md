# Tasks

## 1. Descubrimiento y recuperación

- [ ] 1.1 Sustituir la exploración masiva por la política de lotes del diseño. En `web/tests/refresh.test.ts` contar consultas de IDs, detalles, cronologías y rango con 600 partidas disponibles y aperturas con 0, 3 y 14 novedades. Verificar orden reciente, deduplicación, exclusión de reparaciones implícitas y límites por acción.
- [ ] 1.2 Persistir por perfil los intervalos, cursores y pendientes. Probar en SQLite una descarga heredada de 600 interrumpida, más de 50 novedades, páginas desplazadas, una copia dispersa, interrupción y reintento sin saltos ni duplicados. Diferenciar fin de historial y límite del servicio.
- [ ] 1.3 Acotar la recuperación de permisos y cronologías al lote explícito. Probar con proveedor simulado 428, 429, pertenencia ajena, cambio de rol, importación concurrente y conservación del marcador. Verificar que ningún reintento explora el historial completo.

## 2. Integración en escritorio

- [ ] 2.1 Enlazar alta Riot y apertura al servicio de actualización. Probar un único lote por alta, inicio local sin esperar a la red, reconexión manual, doble montaje, restauración y cambio de perfil durante la descarga. Verificar que la descarga nunca inicia un turno del Coach.
- [ ] 2.2 Separar en la interfaz la navegación local, actualización, continuación y carga anterior. Probar con teclado filtros sin coincidencias, indicadores de cobertura, errores recuperables y actualización local de la selección de revisión sin perder el contexto.
- [ ] 2.3 Ejecutar el recorrido integrado con dos perfiles y Riot simulado. Registrar SHA, entorno y recuentos por operación, comprobar la revisión independiente de persistencia y permisos, ejecutar typecheck, lint, pruebas web, build antes de E2E y `npm run spec:check`. Documentar límites y recuperación para la aceptación Windows.
