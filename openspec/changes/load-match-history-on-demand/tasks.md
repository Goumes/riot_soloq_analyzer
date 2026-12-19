# Tasks

## 1. Descubrimiento y recuperación

- [x] 1.1 Sustituir la exploración masiva por la política de lotes del diseño. En `web/tests/refresh.test.ts` contar consultas de IDs, detalles, cronologías y rango con 600 partidas disponibles y aperturas con 0, 3 y 14 novedades. Verificar orden reciente, deduplicación, exclusión de reparaciones implícitas y límites por acción.
  - Sustituir el ensayo de una exploración de 1.000 IDs por el de páginas voluntarias hasta el límite del servicio. Distinguir apertura vacía sin consulta de rango de actualización manual y conservar las pruebas de fallo independiente de rango.
- [x] 1.2 Persistir por perfil los intervalos, cursores y pendientes. Probar en SQLite una descarga heredada de 600 interrumpida, más de 50 novedades, páginas desplazadas, una copia dispersa, interrupción y reintento sin saltos ni duplicados. Diferenciar fin de historial y límite del servicio.
- [x] 1.3 Acotar la recuperación de permisos y cronologías al lote explícito. Con once reparaciones posibles fuera de la página reciente, verificar cero al abrir y hasta diez al pedirlas. Probar con proveedor simulado 428, 429, pertenencia ajena, cambio de rol, importación concurrente y conservación del marcador. Verificar que ningún reintento explora el historial completo.

## 2. Integración en escritorio

- [x] 2.1 Enlazar alta Riot y apertura al servicio de actualización. Probar un único lote por alta, inicio local sin esperar a la red, reconexión manual, doble montaje, restauración y cambio de perfil durante la descarga. Verificar que la descarga nunca inicia un turno del Coach.
- [x] 2.2 Separar en la interfaz la navegación local, actualización, continuación y carga anterior. Probar con teclado filtros sin coincidencias, indicadores de cobertura y errores recuperables. Comprobar que se identifican solo las altas confirmadas del perfil, se abren sin red y se conservan selección, posición y filtros al volver al historial.
- [ ] 2.3 Sustituir la señal de procesos por el regreso a la ventana propia. Registrar la decisión, el ensayo WMI, el alcance declarado a Riot y las pruebas de foco inicial, visibilidad, ausencia mínima y cancelación sin privilegios.
- [ ] 2.4 Integrar la opción por perfil en Mis partidas y comprobar con reloj simulado, dos perfiles y navegador el inicio desactivado, persistencia, duplicados, resultado tardío, 429, actualización concurrente, cambio de perfil, cierre y recuperación manual. Verificar límites y cero turnos automáticos del Coach.
- [x] 2.5 Ejecutar el recorrido integrado con dos perfiles y Riot simulado. Registrar SHA, entorno y recuentos por operación, comprobar la revisión independiente de persistencia y permisos, ejecutar typecheck, lint, pruebas web, build antes de E2E y `npm run spec:check`. Documentar límites y recuperación para la aceptación Windows.

## Continuidad

El responsable eligió la actualización al volver a SoloQ Lab. Se conserva el [resultado de la prueba de Windows](verification.md) como evidencia del mecanismo descartado. La verificación de escritorio del paquete corresponde al hito de aceptación.
