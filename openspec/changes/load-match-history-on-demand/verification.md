# Historial bajo demanda

## Detección pospartida

Revisión de fuentes del 19 de diciembre de 2026. La [política general de Riot](https://developer.riotgames.com/policies/general) exige someter los cambios del producto a revisión en el portal. La [documentación de League](https://developer.riotgames.com/docs/lol#league-client-api) describe los límites de soporte de la API local del cliente. El flujo propuesto usa Match-V5 para confirmar Solo/Dúo. SoloQ Lab no accede al cliente ni a información de juego en directo.

La referencia de Microsoft para [Win32_ProcessStopTrace](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/krnlprov/win32-processstoptrace) incluye ProcessName y SessionID. Su documentación por sí sola no acredita el acceso de una cuenta estándar en los equipos de destino. El entorno de implementación es Linux. No se dispone de constancia de la revisión de esta función en la ficha privada del producto. La escucha queda desactivada en producción y se mantiene la actualización manual.

### Información aportada por el responsable

El responsable confirma el estado Approved del producto y el uso privado para revisar sus propias cuentas, estadísticas posteriores a las partidas, objetivos y notas, sin asistencia en directo. La descripción aportada no menciona la suscripción local al cierre del juego. Falta confirmar el alcance de la revisión en el portal. El equipo disponible usa Windows 11 con VS Code, WSL y Dev Container. La prueba de la cuenta estándar se realizó en el Windows anfitrión.

### Prueba previa sin el juego

Abrir [probe-windows.ps1](probe-windows.ps1) en VS Code, copiar todo el contenido y pegarlo en una ventana normal de Windows PowerShell 5.1 del equipo anfitrión. La prueba abre un proceso hijo de consola con entrada redirigida, limita la suscripción a su nombre, sesión y PID y lo cierra por su entrada estándar. No requiere instalar software ni cambiar la política de ejecución. Compartir solo la línea JSON. Si el proveedor deniega acceso, conservar el resultado sin elevar privilegios ni cambiar permisos.

El resultado received confirma únicamente la señal sintética. El campo admin_group permite señalar un token de administrador filtrado. En ese caso repetir con una cuenta estándar. Las dos muestras de diez segundos miden el proceso PowerShell con y sin suscripción. No equivalen a medir Tauri o el proveedor WMI del sistema. Esta prueba no cumple por sí sola el ensayo del juego ni habilita la función.

### Resultado en Windows 11

El 19 de diciembre de 2026 el responsable ejecutó `synthetic-stop-v1` (script de `e895e01`, base `f0168b8`) en Windows 11 x64, compilación 26300, Windows PowerShell 5.1.26100.10248. El informe indica `elevated=false` y `admin_group=false`. La suscripción falló en `subscribe` con `ManagementException`, `0x80131501` y código WMI `AccessDenied`.

La prueba no llegó a esperar el evento ni a medir el coste. No hay muestras de CPU o memoria. El resultado descarta esta suscripción en el equipo probado bajo las condiciones de uso previstas. No identifica la causa concreta de la denegación ni demuestra una restricción universal de Windows. No se elevarán permisos ni se cambiarán las reglas de WMI.

### Alternativa pendiente de decisión

[Tauri permite observar el foco de su propia ventana](https://v2.tauri.app/reference/javascript/api/namespacewindow/#onfocuschanged). Se podría ofrecer una comprobación opcional de novedades al volver a SoloQ Lab tras una ausencia, con pausa entre consultas y sin observar otros programas. El foco puede volver sin que haya habido partida y puede no volver tras un cierre. Esta alternativa cambia el disparador y requiere acordar la experiencia, revisar el alcance registrado en Riot y actualizar propuesta, diseño, requisitos y tareas antes de implementarla. No está habilitada ni acredita la detección pospartida.

### Para reanudar 2.3 y 2.4

1. Registrar el resultado y fecha de la revisión en el portal del producto, sin credenciales ni datos de los jugadores. Confirmar que cubre la detección opcional y las consultas posteriores.
2. Si se mantiene la detección al cierre, identificar primero una señal distinta compatible con la cuenta estándar y los límites del diseño. Verificarla con un proceso sintético en el equipo de destino antes del ensayo con el juego. Registrar versión del sistema, SHA, paquete, permisos y sesión. Comparar CPU, memoria y llamadas durante el mismo intervalo de reposo con y sin escucha. Conservar duración y muestras.
3. Probar cierre normal, caída, otra cola y otra sesión. Confirmar que el host solo entrega una señal opaca por cierre local. Verificar que cambiar de perfil, desactivar y cerrar cancela la suscripción y el temporizador. Simular denegación del proveedor y comprobar que el botón manual funciona.
4. Si se acredita la conformidad y la viabilidad, conectar el proveedor nativo a LabApp y repetir el recorrido con dos perfiles. Contar una página de diez por aviso y un máximo de otra tras al menos 60 segundos y la pausa compartida. Comprobar cero solicitudes al Coach, cero reparaciones automáticas y hasta diez altas por cierre. Registrar evidencia antes de cerrar las tareas.

## Recuperación manual

Tras un corte, abrir Mis partidas y comprobar las altas locales. Esperar a que caduque la reserva entre pasos de 15 segundos o la concesión del paso de hasta 120 segundos, además de la pausa de Riot si la hubiese. Usar Continuar para pendientes o huecos. Si cambió el ancla, repetir Continuar para enlazar de nuevo desde la cabecera. Cargar anteriores recorre el extremo antiguo. Las cronologías se solicitan por separado. Tras revocación, volver a autorizar el equipo antes de continuar. Si se detecta una regresión, suspender la sincronización automática, preservar la base local y exportar una copia antes de intervenir.

## Ensayo reproducible

Linux x64, Node 22.23.4, SQLite de Node y proveedor Riot sintético, candidato `312edbf86ca07d1539b81c332559f1f9bc642d08` sobre `772faf73d0ec2792816acb4a188ad04c39f5942c`. En `web`, ejecutar `node --experimental-transform-types --test --experimental-test-isolation=none tests/refresh.test.ts tests/post-game.test.ts tests/profiles.test.ts tests/riot-sync.test.ts`.

| Acción sobre la misma cuenta | Páginas de IDs | Detalles | Cronologías | Rango | Altas |
|---|---:|---:|---:|---:|---:|
| Vinculación con 600 partidas | 1 | 50 | 50 | 0 | 50 |
| Abrir sin novedades | 1 | 0 | 0 | 0 | 0 |
| Abrir con 3 | 1 | 3 | 3 | 0 | 3 |
| Abrir con 14 | 1 | 10 | 10 | 0 | 10 |
| Reabrir sin novedades | 1 | 0 | 0 | 0 | 0 |
| Continuar las 4 pendientes | 0 | 4 | 4 | 0 | 4 |

La muestra usa partidas elegibles del rol entrenado. Se comprobó el orden de los identificadores, las 67 altas únicas y la ausencia de solicitudes de rango en aperturas vacías. Otro ensayo con once cronologías pendientes recupera diez y después una. La prueba de 1.000 posiciones mide descubrimiento por páginas voluntarias interrumpidas. No mide la descarga de 1.000 detalles. Los permisos se prueban con un 428 simulado y los límites compartidos con 429. Si una importación gana la revisión de ingesta durante el descubrimiento se exige otra acción y se evita repetir la consulta remota.

La revisión independiente de persistencia y permisos detectó sustitución de un lote entre pasos, descargas antiguas al ampliar una página de diez, reintentos que impedían llegar al siguiente lote y datos locales desactualizados tras un fallo de transporte. La segunda revisión comprobó la reserva entre pasos, el corte en el primer solapamiento, la rotación de intentos y la recarga local tras el error. Sin bloqueantes para la entrega con el detector nativo desactivado.

En Chromium, los escenarios de `web/e2e/profiles.spec.ts` interceptan la API de actualización y usan dos perfiles sintéticos de la base local. La apertura lenta permite consultar y filtrar antes de que termine la red. Una apertura, una carga anterior y una continuación generan tres peticiones de inicio, cero pasos del perfil abandonado tras la selección y cero turnos automáticos. La vinculación simulada genera un único inicio de alta. Abrir la partida y regresar mantiene el filtro sin otra actualización. Tras una apertura sin conexión, el botón manual permite volver a intentarlo. Los recuentos de peticiones a Riot de la tabla proceden del ensayo SQLite separado.

En ese candidato pasaron typecheck, lint, formato de los 18 archivos aplicables, build, 290 pruebas web, cinco de protección del repositorio y las 38 E2E de Chromium 156.0.8078.4. Las cinco de Git se repitieron con `npm run test:repository` fuera del sandbox que denegaba la creación de repositorios temporales. Tras build, el servidor `web/scripts/e2e-server.mjs` se ejecutó por separado y `SOLOQ_TEST_URL=http://127.0.0.1:5174 npm run test:e2e` usó su base desechable. La validación estricta de OpenSpec cubre 20 entradas vigentes y 29 archivadas.
