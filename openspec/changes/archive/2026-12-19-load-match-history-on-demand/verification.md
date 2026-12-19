# Historial bajo demanda

## Mecanismo descartado en Windows

Revisión de fuentes del 19 de diciembre de 2026. La [política general de Riot](https://developer.riotgames.com/policies/general) exige someter los cambios del producto a revisión en el portal. La [documentación de League](https://developer.riotgames.com/docs/lol#league-client-api) describe los límites de soporte de la API local del cliente. El flujo propuesto usa Match-V5 para confirmar Solo/Dúo. SoloQ Lab no accede al cliente ni a información de juego en directo.

La referencia de Microsoft para [Win32_ProcessStopTrace](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/krnlprov/win32-processstoptrace) incluye ProcessName y SessionID. Su documentación por sí sola no acredita el acceso de una cuenta estándar en los equipos de destino. El entorno de implementación es Linux. No se dispone de constancia de la revisión de esta función en la ficha privada del producto. El producto no incorpora la suscripción WMI.

### Información aportada por el responsable

El responsable confirma el estado Approved del producto y el uso privado para revisar sus propias cuentas, estadísticas posteriores a las partidas, objetivos y notas, sin asistencia en directo. La descripción aportada no menciona la suscripción local al cierre del juego. Falta confirmar el alcance de la revisión en el portal. El equipo disponible usa Windows 11 con VS Code, WSL y Dev Container. La prueba de la cuenta estándar se realizó en el Windows anfitrión.

### Ensayo histórico sin el juego

El [script de diagnóstico](probe-windows.ps1) abrió un proceso hijo de consola y limitó la suscripción a su nombre, sesión y PID. La prueba no forma parte del programa ni hace falta repetirla.

### Resultado en Windows 11

El 19 de diciembre de 2026 el responsable ejecutó `synthetic-stop-v1` (script de `e895e01`, base `f0168b8`) en Windows 11 x64, compilación 26300, Windows PowerShell 5.1.26100.10248. El informe indica `elevated=false` y `admin_group=false`. La suscripción falló en `subscribe` con `ManagementException`, `0x80131501` y código WMI `AccessDenied`.

La prueba no llegó a esperar el evento ni a medir el coste. No hay muestras de CPU o memoria. El resultado descarta esta suscripción en el equipo probado bajo las condiciones de uso previstas. No identifica la causa concreta de la denegación ni demuestra una restricción universal de Windows. No se elevarán permisos ni se cambiarán las reglas de WMI.

## Comprobación al volver

El 19 de diciembre de 2026 el responsable eligió recuperar el foco de SoloQ Lab como disparador. El cliente observa eventos de su propia ventana, sin privilegios adicionales. El jugador puede activar «Actualizar al volver a SoloQ Lab» en Mis partidas. El ajuste es independiente para cada perfil. Volver a la ventana no acredita una partida jugada. La acción interna `signal` reutiliza el presupuesto existente de Match-V5.

Para la ficha de Riot, describir la comprobación opcional del historial reciente al volver a la aplicación tras al menos un minuto, sin acceso a procesos, al cliente de League ni a datos en directo. Presentar la novedad para revisión antes de distribuir la versión. La aprobación previa del producto no acredita esa revisión. La aceptación del paquete deberá repetir en Windows el cambio de foco, la minimización, la restauración y la actualización manual con cuenta estándar.

La revisión independiente identificó dos riesgos. Una pausa de Riot durante los detalles podía repetir pasos sin límite y un aviso genérico podía ocultar la causa del error. La segunda revisión verificó la interrupción del lote, la conservación de los avisos específicos y el acceso a Continuar. Solo se reintenta automáticamente el descubrimiento vacío o limitado por cuota, una vez y después de la pausa aplicable.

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

## Regreso a SoloQ Lab

La [PR #60](https://github.com/Goumes/riot_soloq_analyzer/pull/60) quedó integrada en `f0168b8`. En `863f6c29116c3400faa96a50f1af89411fd5f0fb`, Linux x64, Node 22.23.4 y SQLite, las 36 pruebas de `web/tests/refresh.test.ts` incluyen un regreso con 60 partidas disponibles. Se solicitaron una página de diez IDs, diez detalles, diez cronologías y cero rangos. Abrir después no descargó las 40 partidas anteriores de la ventana ampliada hasta pedir Continuar.

Desde `web`, ejecutar `node --experimental-transform-types --test --experimental-test-isolation=none tests/history-return.test.ts tests/refresh.test.ts`. El reloj simulado distingue 59.999 y 60.000 ms, exige visibilidad y foco y agrupa eventos. Una pausa de 120 segundos se respeta sin tercer intento. Se comprueban también la concurrencia, la salida, el cierre, el éxito manual y una respuesta posterior al desmontaje del perfil.

Con el mismo código de producto pasaron typecheck, lint, formato, build, 291 pruebas web y cinco del repositorio. En Chromium 156.0.8078.4 con el servidor sintético anterior pasaron 38 escenarios y el nuevo cerró la página durante la última recarga. En `d91c39f860cca4ef48b90b074d2709c9e9e91e8e` solo se añadió la espera a que vuelva a estar disponible el botón manual. El recorrido corregido pasó tres veces con `npm run test:e2e -- --grep 'al volver solo consulta' --repeat-each=3` desde web con SOLOQ_TEST_URL configurada.

El recorrido usa dos perfiles, eventos de foco simulados y persistencia real de la preferencia. Con la opción apagada o tras un segundo fuera no apareció ninguna petición por regreso. Se observaron una apertura, dos regresos de 61 segundos, una actualización manual que canceló el reintento y una continuación. El segundo regreso recibió una pausa durante el primer paso y no lo repitió tras 125 segundos. Cero turnos del Coach. Estas pruebas no miden WebView2 ni consultan cuentas reales.

En la [primera ejecución de la PR #61](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50515106703) pasó el escenario de regreso. El de alta y reconexión finalizó mientras seguía pendiente la recarga de bootstrap tras la actualización manual. Se añadió la misma espera al botón habilitado en esa prueba. El código de producto sigue en `863f6c2`.
