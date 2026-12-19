# Tasks

## 1. Descubrimiento y recuperación

- [x] 1.1 Sustituir la exploración masiva por la política de lotes del diseño. En `web/tests/refresh.test.ts` contar consultas de IDs, detalles, cronologías y rango con 600 partidas disponibles y aperturas con 0, 3 y 14 novedades. Verificar orden reciente, deduplicación, exclusión de reparaciones implícitas y límites por acción.
  - Sustituir el ensayo de una exploración de 1.000 IDs por el de páginas voluntarias hasta el límite del servicio. Distinguir apertura vacía sin consulta de rango de actualización manual y conservar las pruebas de fallo independiente de rango.
- [x] 1.2 Persistir por perfil los intervalos, cursores y pendientes. Probar en SQLite una descarga heredada de 600 interrumpida, más de 50 novedades, páginas desplazadas, una copia dispersa, interrupción y reintento sin saltos ni duplicados. Diferenciar fin de historial y límite del servicio.
- [x] 1.3 Acotar la recuperación de permisos y cronologías al lote explícito. Con once reparaciones posibles fuera de la página reciente, verificar cero al abrir y hasta diez al pedirlas. Probar con proveedor simulado 428, 429, pertenencia ajena, cambio de rol, importación concurrente y conservación del marcador. Verificar que ningún reintento explora el historial completo.

## 2. Integración en escritorio

- [x] 2.1 Enlazar alta Riot y apertura al servicio de actualización. Probar un único lote por alta, inicio local sin esperar a la red, reconexión manual, doble montaje, restauración y cambio de perfil durante la descarga. Verificar que la descarga nunca inicia un turno del Coach.
- [x] 2.2 Separar en la interfaz la navegación local, actualización, continuación y carga anterior. Probar con teclado filtros sin coincidencias, indicadores de cobertura y errores recuperables. Comprobar que se identifican solo las altas confirmadas del perfil, se abren sin red y se conservan selección, posición y filtros al volver al historial.
- [ ] 2.3 Verificar la señal local y la conformidad con Riot según el diseño. Registrar fuentes, estado de la revisión del producto y ensayo Windows con cuenta estándar, cierre normal, caída, otra cola y coste en reposo. Si falta evidencia, registrar la condición de reanudación antes de habilitar la opción.
- [ ] 2.4 Integrar la preferencia por perfil y el aviso con el servicio existente. Probar con reloj y proveedor simulados detección desactivada, señal duplicada, resultado tardío, 429, actualización concurrente, cambio de perfil, cierre y fallo del detector. Verificar límites, disponibilidad manual y cero turnos automáticos del Coach.
- [x] 2.5 Ejecutar el recorrido integrado con dos perfiles y Riot simulado. Registrar SHA, entorno y recuentos por operación, comprobar la revisión independiente de persistencia y permisos, ejecutar typecheck, lint, pruebas web, build antes de E2E y `npm run spec:check`. Documentar límites y recuperación para la aceptación Windows.

## Continuidad

- **Bloqueo.** 2.3 Windows 11 x64 denegó la suscripción sintética a Win32_ProcessStopTrace con cuenta estándar (AccessDenied). Falta una señal viable sin elevación, el ensayo con el juego y la revisión específica de Riot. Véase [aceptación y recuperación](verification.md).
- **Bloqueo.** 2.4 La aplicación conserva el proveedor nativo desconectado hasta verificar 2.3. La preferencia y la lógica de reintento se prueban con un proveedor simulado.
