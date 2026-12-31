# Verificación de la repetición oficial

## Cancelación y cambio de perfil

El 31 de diciembre de 2026 el jugador confirmó ambos recorridos en Windows x64 con el clon local `1b51135` (web compilada desde `c059486`, auxiliar de `cbb66cd`). Al pulsar **Cancelar selección** durante la captura, la repetición siguió en pausa y no apareció una imagen tardía. Tras añadir una captura, cambiar de perfil y volver al original, la selección estaba vacía.

League se probó detrás de SoloQ. El jugador no podía minimizar el juego. En [Windows 2025 x64 de la PR #96](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/52957004443/job/163960418019), `ea8cffd` pasó la captura sintética y la restitución del mismo formulario minimizado al cerrar el canal antes y después de la señal de disponibilidad. El ensayo automatizado de Chromium con reproductor simulado verificó la cancelación, el descarte ante fallo y la ausencia de inferencias. El envío al Coach queda pendiente en 3.2.

## Probar la miniatura local

El 31 de diciembre de 2026 el jugador confirmó en el clon local de Windows x64 preparado en `4d04faa` que el visor ocupa la ventana completa y que la imagen de 480 × 270 es ilegible. En Linux x64, Node 22.23.4 y Chromium, el ensayo con SQLite y reproductor simulado pasó en el clon y en #96 `d562f0d` con teclado, pérdida del vínculo y cambio de perfil. Con una fuente sintética 16:9 en el clon, las cuatro esquinas quedaron visibles a 1238 × 696, 1782 × 1002 y 882 × 496 en ventanas de 1366 × 768, 1920 × 1080 y 900 × 1000 respectivamente. La ampliación conserva el encuadre pero no recupera los detalles perdidos al reducir. La prueba de mayor resolución se recoge a continuación.

El mismo día, el jugador confirmó que la imagen se ve bien en el visor con el clon local de Windows x64 compilado desde `686f9f4`. La vista conserva hasta 1920 × 1080. La resolución efectiva del juego no se midió. En #96 pasaron [web y escritorio](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/52953935604) y [OpenSpec](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/52953935438) sobre `fa9703e`. La prueba del jugador acredita la legibilidad local, sin validar el instalador ni el envío al Coach.

El 30 de diciembre de 2026 el jugador confirmó el recorrido de selección en Windows x64 con el clon local preparado en `8a3b2e7` (código `4218e11`). Añadió tres capturas de la misma jugada en pausas distintas, comprobó el límite de tres, retiró una y descartó las restantes. Esta prueba no cubre cancelar una captura en curso, minimizar League, cambiar de perfil ni enviar al Coach.

El 30 de diciembre de 2026 el jugador confirmó que se realizó la captura y vio la miniatura con SoloQ Lab a pantalla completa y League en modo ventana detrás. El clon de Windows x64 preparado para esa prueba fue `8553a2d` (código `54b9330`, corrección equivalente en #96 `06475b9`). La captura de la ventana cubierta queda acreditada en el clon local. League no estaba minimizado. No se verificaron aquí la restitución tras minimizar, el instalador ni el envío al Coach.

El jugador comunicó el fallo del paso 4 en Windows con el clon preparado en `1716dc5` (código `e18aaa6`). El auxiliar había obtenido las dimensiones de la ventana. No se pudo distinguir entre la creación de la sesión, la captura y la liberación de recursos. La prueba posterior con League confirmó la recuperación del recorrido.

En [Windows de GitHub Actions](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/52738718107/job/163226342704), el autoensayo de `effbea0` reprodujo un fallo de conversión de PowerShell (PSInvalidCastException) en el paso 41 al crear el grupo de fotogramas de la ventana sintética. Se trasladó la conversión de interfaces WinRT al CLR en el auxiliar C# para crear el grupo y copiar la superficie. La coincidencia con el paso general de League no demuestra por sí sola que la causa sea idéntica.

La nueva prueba usa dos búferes en el [grupo de fotogramas](https://learn.microsoft.com/en-us/uwp/api/windows.graphics.capture.direct3d11captureframepool), trata la exclusión del cursor como opcional y cierra los recursos por la interfaz IDisposable. Con SoloQ a pantalla completa, dejar League sin bordes detrás de SoloQ. Si Windows permite minimizar League, probar también con League inicialmente minimizado y comprobar que conserva ese estado al final. No forzar ese modo si League lo impide.

Solo si la ventana vinculada estaba minimizada, el auxiliar intenta restaurarla sin activarla y volver a minimizarla con [ShowWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-showwindow). Un proceso separado conserva la responsabilidad al cerrarse el canal de captura. Ante cambio de identidad o activación detectada por el jugador no se intenta minimizar otra vez. Si el juego se bloquea, la restitución puede demorarse. Si falla la verificación se descarta la imagen.

Para probar la selección local, cerrar SoloQ y volver a abrir `.\.tools\SoloQ.cmd`. Fijar primero una jugada y pausar en tres segundos distintos de la repetición vinculada. Usar **Añadir captura** en cada pausa. Comprobar los tiempos y el límite de tres, retirar una imagen y descartar el resto. Cambiar de jugada o perder el vínculo debe vaciar la selección. No enviar imágenes para acreditar el resultado.

El candidato utiliza [CreateForWindow](https://learn.microsoft.com/en-us/windows/win32/api/windows.graphics.capture.interop/nf-windows-graphics-capture-interop-igraphicscaptureiteminterop-createforwindow) y [SoftwareBitmap](https://learn.microsoft.com/en-us/uwp/api/windows.graphics.imaging.softwarebitmap). El auxiliar comprueba la ventana antes de crear el objeto, al iniciar la captura, tras recibir el primer fotograma y antes de devolver la miniatura. No intenta capturar la pantalla como alternativa. Los pasos de fallo temporales distinguen inicialización de Windows (1), dispositivo gráfico (2), ventana y dimensiones (3), preparación de la ventana (40), grupo de fotogramas (41), sesión (42), comprobación previa (43), inicio (44), lectura (45), espera agotada (46), dimensiones (47), cierre y verificación (48), restitución (49), copia de superficie (5) y conversión (6). No se comunica el error nativo.

La prueba no inicia inferencias ni adjunta archivos. La respuesta local usa `no-store`. El host borra el búfer recibido y el lienzo se limpia al descartar la imagen. Las cadenas temporales quedan sujetas a la recolección de memoria. Eliminar estos controles y mensajes de prueba en 4.2.

## Comprobar la ventana de la repetición

El 30 de diciembre de 2026 el jugador confirmó que **Comprobar ventana** funciona en una repetición real en modo sin bordes, el único modo que prevé utilizar. El clon de Windows x64 preparado para ese ensayo fue `ca617a4` (código `3d11a6ef`). No pudo minimizar League. La minimización y restauración en League quedan sin verificar. Esta observación acredita la detección de la ventana, sin validar la lectura de imágenes.

Si hay varias ventanas, cambia la selección o Windows no puede comprobarla, conservar el texto y el control mientras el vínculo siga vigente. No elegir por título, ventana activa ni tamaño. En pantalla completa exclusiva volver a SoloQ puede minimizar League. En ese caso repetir en modo ventana sin bordes. El resultado describe únicamente esa comprobación.

El auxiliar `desktop/replay-window.ps1 -SelfTest` comprueba la selección con datos sintéticos. En Windows añade una ventana vacía que se muestra y se oculta. La ficha no ejecuta el autoensayo. El diagnóstico no lee píxeles, no envía imágenes ni pide respuestas al Coach. La lectura del reloj sigue activa.

## Control y cierre confirmados en Windows

El 29 de diciembre de 2026 el jugador probó el candidato local de Windows x64 del clon conjunto `5b4691ee4e0151c1c0582351f3438cd0b442ffef` (código `925b87f56ff975f48401b818636b7f3e27f6f722`). La ficha confirmó TLS, proceso, versión y modo de repetición de la apertura. La comprobación no identificó la partida. El jugador confirmó que funcionó el recorrido de vínculo y control solicitado, que incluía reloj, pausa, marcado, salto a 12:34 y reanudación. La confirmación fue global. Al cerrar, comunicó explícitamente la pérdida del vínculo y la restauración del ajuste al terminar la revisión oficial.

Esta prueba acredita el recorrido del clon con League real. No se midieron en Windows el tiempo exacto en segundo plano ni las solicitudes de red. El éxito posterior a la exclusión del puerto 2999 no determina por sí solo la causa de los fallos anteriores. No se ensayó el instalador ni se activaron capturas. No hace falta repetir los diagnósticos de propietario si no reaparece el fallo.

### Comprobaciones automáticas del vínculo y del regreso

El mismo día, en Linux x64 con Node 22.23.4 y PowerShell 7.4.19, se verificaron el clon conjunto anterior y la rama de la [PR #96](https://github.com/Goumes/riot_soloq_analyzer/pull/96) en `a6c534c6c3f9130e6d93a5dff11d1554a93c74fc` (código `14b10ac29b16943aeed2c1f412d4b28e457a4aab`). Los dos árboles comparten el verificador de la apertura, el propietario de la conexión y el adaptador de playback. La interfaz del clon incluye además el trabajo de #95.

- En cada árbol pasaron 32 pruebas de `replay-control.test.ts`, `history-return.test.ts`, `playback.test.mjs` y `mode.test.mjs`. Cubren partida discordante, confirmación manual, API desactivada, cambio de perfil, pérdida del proceso, sesión en curso, espectador y cambio de modo durante TLS. `connection-tls.ps1` comprobó el certificado válido y el rechazo de raíz o dirección incorrectas sin transmitir datos de aplicación.
- Con la web compilada, Chromium, SQLite y un reproductor HTTPS simulado, `control-ui.mjs` comprobó pausa, marcado, reanudación y salto al segundo 754. Tras la desconexión y 61 segundos simulados fuera de la aplicación con la actualización activa, el regreso y otros 65 segundos no generaron nuevas lecturas, consultas de historial ni turnos del Coach. Una ausencia normal posterior de 61 segundos sí generó la comprobación esperada.
- Solo en el clon conjunto, `control-ui.mjs --lead-in` comprobó también el salto al segundo 744 sin mover la jugada marcada en 754. Sin vínculo, `replay-review.spec.ts` comprobó que la guía de una jugada en 0:04 empieza en 0:00 sin contactar con el reproductor. `review.mjs` verificó el cambio entre perfiles sintéticos con la misma partida y la invalidación del vínculo.

## Bloqueo de propietario en Windows

**Última sesión del 23 de diciembre de 2026.** El jugador abrió la repetición desde SoloQ, League indicó reproducción y el fallo ocurrió al pulsar **Vincular repetición oficial**, antes de la confirmación manual. En el clon conjunto con el código de `9517d11` comunicó estos dos resultados consecutivos en la misma repetición.

| Acción | Mensaje literal |
|---|---|
| Vincular repetición oficial | No se pudo vincular. Windows no pudo verificar la escucha del reproductor. Espera a ver el mapa y vuelve a vincular. |
| Comprobar conexión con League | No se pudo confirmar que la conexión siga perteneciendo al mismo proceso de League. |

En `2bc94c9` el primer fallo aún era genérico. Una prueba intermedia señaló la escucha. En `7de8015` apareció el aviso de propietario de conexión, que todavía agrupaba escucha y conexión establecida. En `9517d11` se separaron ambas rutas. El fallo de **Vincular** se produce en `desktop/replay-playback.mjs` al llamar a `listener(0, stop)`, antes de iniciar el auxiliar persistente, de conectar a playback y de pedir confirmación. El diagnóstico independiente llega a la comprobación del extremo servidor TCP y comparte una categoría para los controles anterior y posterior a TLS. Ese mensaje no establece cuál falló ni demuestra que el certificado sea incorrecto. Ningún mensaje identifica otro proceso.

### Resultado de propietario del 29 de diciembre

El jugador comunicó el resultado del ensayo en Windows del clon conjunto (script de `5833dda138ecf6ce442998008867ac1217ec2601`, igual al de `6cadc77` de #96). Proceso fue `Unico` y Escucha fue `OtroPropietario`. TCP, AntesTLS, TLS y DespuesTLS quedaron en `SinProbar`. Windows devolvió una sola fila de escucha con un PID positivo distinto del juego observado. El ensayo se detuvo antes de abrir un socket. La tabla no identifica la aplicación, la duración de la discrepancia ni el resultado de TLS. Tampoco explica por sí sola el fallo de otra sesión el 23.

### Misma instancia antes, durante y después

El 29 de diciembre el jugador comunicó el resultado de `listener-cycle.ps1` en Windows (clon conjunto con el script de `c3883daebcd6451837578846dd6f58bb0e978594`, igual al de `86ed5ba` en #96).

| Fase | Juego | Escucha en 127.0.0.1:2999 | Frente a la reproducción |
|---|---|---|---|
| Antes | Ausente | OtroNombre | MismaInstancia |
| Durante | Unico | OtroNombre | Referencia |
| Después | Ausente | OtroNombre | MismaInstancia |

Windows atribuyó la escucha al mismo PID con la misma hora de inicio en las tres muestras. El juego solo apareció durante la reproducción y no era el propietario. Esperar al mapa no resolvió la discrepancia. Las muestras no prueban continuidad entre lecturas. `OtroNombre` agrupa los nombres distintos de los cuatro reconocidos por el ensayo. No identifica al programa, no demuestra que sea un reenvío ni indica si el juego pudo escuchar en otra dirección. El jugador no comunicó el estado de restauración en esta ejecución. El ensayo no conectó con League.

### Reaparición de una escucha ajena

El 29 de diciembre el jugador confirmó en Windows que **Comprobar conexión con League** detectó una escucha con el juego cerrado. En esa muestra vio `Code.exe` en el Monitor de recursos. Una comprobación posterior con el juego cerrado no detectó escucha. En el siguiente intento el vínculo no verificó la escucha y el diagnóstico devolvió «No se pudo establecer la conexión local con League». Más tarde la ficha volvió a indicar que otro proceso escuchaba en el puerto del reproductor.

En el código de `a11603e` esa primera respuesta del diagnóstico agrupaba la consulta sin filas y el fallo al abrir TCP. No se puede reconstruir cuál ocurrió. La última muestra no identificó al propietario. No consta que el editor restableciera un reenvío, que League llegara a escuchar ni que el ajuste se restaurara en este recorrido.

El contenedor solo solicitaba reenviar 5173. Ahora se indica `onAutoForward: "ignore"` para 2999 en [la configuración del contenedor](../../../.devcontainer/devcontainer.json). En el clon local se aplicó también a `remote.portsAttributes` en el espacio de trabajo de VS Code, fuera de Git. El [esquema de Dev Containers](https://github.com/devcontainers/spec/blob/main/schemas/devContainer.base.schema.json) admite esa opción y [VS Code la consulta al detectar puertos](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/remote/browser/remoteExplorer.ts). Solo afecta al reenvío automático del puerto indicado. No cierra reenvíos activos, reserva el puerto en Windows ni impide que lo use otra aplicación.

### Si reaparece la discrepancia de propietario

Procedimiento de diagnóstico para una futura incidencia. No repetir el ensayo de tres fases ni reconstruir el contenedor para el clon actual.

1. Cerrar la repetición anterior y pulsar **Terminar revisión oficial**. Dejar abierto el cliente de League. En **Puertos** de VS Code revisar la dirección local de los reenvíos. Si hay uno que usa el puerto local 2999 y pertenece a esta sesión de desarrollo, detener solo ese reenvío. Conservar 5173.
2. Cerrar SoloQ y volver a abrir `.\.tools\SoloQ.cmd` sin elevar permisos. En la ficha de una partida terminada pulsar **Comprobar conexión con League** con el juego cerrado. Si sigue ocupado, comprobar localmente el propietario en **Monitor de recursos → Red → Puertos de escucha** para TCP, dirección `127.0.0.1` y puerto 2999. Si vuelve a aparecer el editor, observar si también reapareció la fila de reenvío en Puertos. No terminar procesos, desactivar servicios ni compartir capturas, rutas o identificadores. Si no puede aclararse la ocupación, detener aquí el ensayo.
3. Si no se detecta escucha, abrir desde esa ficha una SoloQ compatible ya descargada de más de 13 minutos. Con el mapa visible, pulsar **Comprobar conexión con League** antes de vincular. Conservar el primer mensaje literal y si reapareció el reenvío. La nueva ficha distingue juego sin escucha IPv4, escucha ajena, comprobación inconclusa y fallo TCP tras confirmar la escucha. No inferir el motivo de un fallo solo a partir de la ausencia de filas.
4. Si el proceso, el modo, la versión y TLS coinciden, continuar desde **Vincular repetición oficial** en el [paso 2 del recorrido de control](#probar-el-control-desde-soloq-lab) sin repetir la apertura. Ante un fallo, cerrar la repetición, terminar la revisión y observar la restauración.

La aplicación solo consulta la escucha a petición del jugador. Sin juego y sin referencia de apertura no abre sockets al juego. Con juego contrasta el propietario IPv4 antes y después de preparar TLS y exige que el extremo servidor de la conexión corresponda a la instancia comprobada antes y después del protocolo TLS. Ante otro propietario, el indicio de `[::1]:2999` se obtiene de la tabla local sin conectar a IPv6. No hay destino alternativo ni autorización de playback en el diagnóstico.

### Procedimiento del ciclo ya realizado

1. Con el cliente de League abierto y el juego cerrado, cerrar SoloQ y volver a abrir `.\.tools\SoloQ.cmd`. Desde PowerShell en la raíz del clon iniciar el ensayo y seguir las tres pausas de la misma ventana.

   ```powershell
   powershell.exe -NoProfile -File .\experiments\desktop-replay\listener-cycle.ps1
   ```

2. Pulsar Intro con el juego aún cerrado. Esperar al siguiente aviso, abrir desde la ficha una repetición ya descargada y pulsar Intro al ver el mapa. Esperar al tercer aviso. El ensayo es pasivo y nunca abre conexiones. No hace falta vincular ni diagnosticar desde la ficha.
3. Cerrar la repetición, terminar la revisión oficial y observar si SoloQ restaura el ajuste. Dejar el cliente abierto y pulsar Intro. Compartir solo los ocho campos de la tabla y si terminó la restauración. Si una fase no se puede preparar, interrumpir con Ctrl+C y terminar la revisión.

Cada fase contrasta dos lecturas de la escucha IPv4 de bucle local y dos del juego. `MismoJuego` exige coincidencia de PID e inicio con el único juego observado. Los valores que empiezan por `Nombre` son coincidencias de nombre y `OtroNombre` agrupa todo lo demás. Ningún nombre autoriza una conexión. `MismaInstancia` compara PID e inicio del propietario con la fase de reproducción. `OtraInstancia` incluye el PID reutilizado. `SinComparar` indica falta de identidad estable en alguna de las fases.

Si la misma instancia ajena aparece en las tres fases, investigar una escucha persistente ajena a la vida de esa repetición. Si solo aparece durante el juego, estudiar su relación con el arranque sin confiar en el nombre. Si aparece `MismoJuego`, tratarlo como una muestra nueva, mantener la validación del extremo TCP y volver al recorrido de control solo cuando se pueda verificar la conexión. Un cambio entre las dos lecturas o una consulta fallida deja el origen abierto. No cerrar procesos ajenos, cambiar puertos ni elevar permisos.

### Ensayo de propietario en Windows

Procedimiento histórico ya realizado el 29 de diciembre.

Con cuenta estándar, abre desde la ficha una repetición ya descargada y espera al mapa. Mantén abierta la revisión. Desde la raíz del clon ejecuta una sola vez en PowerShell lo siguiente.

```powershell
powershell.exe -NoProfile -NonInteractive -File .\experiments\desktop-replay\owner-report.ps1
```

Comparte únicamente los valores de Proceso, Escucha, TCP, AntesTLS, TLS y DespuesTLS. Después cierra la repetición y termina la revisión para restaurar el ajuste. No hace falta pulsar Vincular ni Comprobar conexión. Este ensayo independiente no envía HTTP al juego ni guarda resultados.

El ensayo reproduce el filtro IPv4 de `owner(0)` y el de la conexión establecida de `Test-Owner` y `Get-ReplayOwner`. Comprueba el proceso por PID y hora de inicio en cada muestra y contrasta también la referencia original. La conexión es propia del ensayo. Los resultados no acreditan el modo, la partida ni otra conexión.

- `SinFilas` indica una consulta vacía. `ConsultaFallida` indica que no se obtuvo la tabla. En ambos casos se prueba por separado el extremo TCP local. Una coincidencia TCP no sustituye la escucha para vincular.
- `VariasFilas`, `SinPropietario` y `OtroPropietario` distinguen ambigüedad, identificador ausente o cero y discrepancia. `SinExtremo` indica que falta el extremo local de la conexión.
- `ProcesoTerminado`, `InicioDistinto` y `ProcesoDesconocido` distinguen salida, cambio de instancia y falta de verificación. `ReferenciaInestable` señala que la referencia original falló aunque la consulta nueva coincidiera.
- TLS exige que AntesTLS sea `Coincide` y reutiliza la validación del candidato. `SinProbar` indica una etapa omitida. Un fallo de TLS por sí solo no identifica la causa.

Conservar la revisión manual si falla cualquier etapa. Si todo coincide, contrastar las diferencias con la ejecución desde el host antes de atribuir una causa. Mantener la verificación de propiedad y modo en cada operación. No elevar permisos ni aceptar una confirmación humana como prueba de propiedad.

## Probar el control desde SoloQ Lab

Recorrido de referencia tras la [confirmación del jugador](#control-y-cierre-confirmados-en-windows). El control es voluntario y solo está disponible para una repetición que haya abierto SoloQ desde esa ficha.

1. Cierra SoloQ y cualquier partida o repetición. Deja abierto el cliente de League en el inicio con la cuenta del perfil. Abre `.\.tools\SoloQ.cmd`.
2. Elige una SoloQ compatible de más de 13 minutos. En **Revisión → Explorar la partida** pulsa **Abrir repetición**. Cuando League indique reproducción y ya veas el mapa, vuelve a la misma ficha y pulsa **Vincular repetición oficial**. El botón de comprobar la conexión es opcional.
3. El vínculo hace una primera lectura. Si no reconoces la partida, pulsa **Desvincular**. Solo si es la correcta, pulsa **Sí, corresponde a esta partida**. Debe aparecer **Vínculo manual** y un reloj que avance con League.
4. Pulsa **Pausar** y comprueba la pausa en League. Pulsa **Marcar desde la repetición** y comprueba que la jugada se fija en el segundo mostrado. Introduce también `12:34` en **Instante de juego** y pulsa **Marcar jugada**. Prueba **Ver desde 12:24**, **Saltar a 12:34** y **Reanudar**. Comprueba los saltos y el avance en League. El tramo previo pertenece al clon conjunto con la PR #95.
5. Con el vínculo activo, vuelve a League y deja SoloQ en segundo plano más de un minuto. Cierra la repetición, regresa a SoloQ y comprueba la pérdida del vínculo y la disponibilidad del marcado manual. La vuelta no debe iniciar una actualización del historial ni una consulta al Coach. Pulsa **Terminar revisión oficial** y comprueba el aviso de restauración o conservación del ajuste.
6. Si falla algún paso, detén la prueba, cierra la repetición y termina la revisión. Comunica únicamente el paso, el mensaje sin identificadores y qué controles tuvieron efecto en League. Evita capturas, rutas, registros o datos de cuenta. Para comprobar un fallo de vínculo puedes usar **Comprobar conexión con League** mientras siga abierta.

El host exige una apertura vigente, usa un auxiliar local durante el vínculo y contrasta el propietario de cada conexión TLS. Comprueba el modo antes de conectarse, justo antes del envío y tras la respuesta. El diagnóstico no concede acceso a playback. Sin confirmación no se realizan cambios ni lecturas periódicas. Una sesión sin operaciones durante dos minutos caduca. Desvincular libera el control y deja la preparación activa hasta terminar. No se habilitan imágenes ni se modifica el instalador.

## Resultado positivo de la apertura en Windows

El 23 de diciembre de 2026, en el clon conjunto de Windows x64 `711775f69954136705e938e2c3282e3038ff0123` con el código de `14c377db405fa4fcc4af01a429b57299182a01fd`, el jugador comunicó el resultado de **Comprobar conexión con League** desde la ficha.

> La conexión TLS, el proceso y la versión coinciden con la apertura. League indica repetición. La partida sigue sin identificar y el control está desactivado.

La respuesta `linkedTls` exige la misma instancia del cliente, fase None, reproducción afirmativa y partida negativa antes y después de la prueba, inicio del juego dentro del intervalo de la orden, padre coincidente, ruta esperada, versión del archivo coincidente con League y comprobación del propietario de la conexión TLS. Se resuelve la incertidumbre de versión para esta apertura. La prueba no registra el número de versión ni acredita la identidad del contenido, una conexión posterior, un comando de reproducción, capturas o el instalador. No hace falta repetir estos ensayos para pasar al adaptador.

## Comprobar el proceso desde la ficha después de abrir

Este ensayo del 23 de diciembre sustituye la necesidad de volver a ejecutar el contraste externo en este equipo. Usar el clon conjunto de Windows x64 `14c377db405fa4fcc4af01a429b57299182a01fd` con los cambios de `ee7209a4839a695c944b6364bb908c49e1876b80` de la PR #96.

1. Cierra SoloQ, la partida y el espectador. Deja abierto el cliente de League en el inicio con la cuenta del perfil. Abre `.\.tools\SoloQ.cmd` sin elevar permisos.
2. En **Revisión → Explorar la partida** pulsa **Abrir repetición** en una SoloQ que ya esté descargada. Esta vez debe abrirla SoloQ para poder medir el inicio. Espera al aviso de reproducción de League y a que se vea el mapa.
3. Vuelve a la ficha con la repetición abierta y pulsa **Comprobar conexión con League**. Comparte solo el mensaje de la comprobación. Si League solo aceptó la solicitud sin confirmar la reproducción, indica también ese aviso. No hace falta enviar capturas ni identificadores.
4. Cierra la repetición y pulsa **Terminar revisión oficial**. El resultado de la comprobación debe desaparecer al terminar. No cambies archivos ni permisos.

El host conserva en memoria el instante de envío de la orden y de la primera confirmación del cliente. Comprueba el mismo proceso del cliente y su estado antes y después de TLS, el proceso hijo de la instalación, su hora de inicio, la versión y el propietario de la conexión del juego. La función [QueryFullProcessImageName de Windows](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-queryfullprocessimagenamew) permite pedir la ruta con derechos de consulta limitada si la propiedad de PowerShell no da resultado. Si Windows no la facilita, se mantiene la incertidumbre aunque coincidan las versiones en disco y en el cliente. No se consultan argumentos ni memoria del juego.

Un resultado positivo acredita coincidencias de la apertura en esa comprobación. No identifica el contenido de la partida. Sin confirmación de inicio en plazo solo hay diagnóstico TLS básico. Cualquier resultado mantiene la revisión manual, sin HTTP al juego ni capturas. No pedir otra partida ni repetir la muestra de espectador para comprobar la versión.

## Contrastar repetición y espectador sin controlar el juego

Ensayo puntual de 2.1 para el clon de Windows x64, con cuenta estándar. Se busca saber si el mismo cliente muestra indicadores distintos al ver una repetición descargada y al observar una partida en directo. También se contrasta si Windows permite relacionar el proceso de League con el de la escucha local. No hace falta jugar una partida, editar archivos, elevar permisos ni instalar certificados.

1. Abre SoloQ y una **repetición ya descargada** desde su ficha. Espera a que se vea el mapa. Con la repetición abierta, ejecuta `.\experiments\desktop-replay\ReplayMode.cmd` y escribe `REPLAY`. En el clon local también puedes usar el acceso directo `.\.tools\ReplayMode.cmd`. La ventana espera una tecla al final.
2. Comparte únicamente la tabla de categorías o el mensaje de etapa. Cierra la repetición y pulsa **Terminar revisión oficial** para que SoloQ restituya el ajuste. Si la prueba falla, conserva la configuración y los permisos.
3. En otro momento, solo si tienes disponible la opción de **observar** una partida en directo en League, entra como espectador desde League. Con la partida cargada, ejecuta el mismo diagnóstico y escribe `ESPECTADOR`. Si no tienes esa opción, basta el primer resultado. No ejecutar mientras juegas.

El lanzador usa Node del clon y lee dos veces solo la configuración de repeticiones y la fase del cliente mediante TLS local. El host comprueba la identidad de la conexión del cliente antes de transmitir. Windows contrasta las instancias y la escucha del juego antes y después, sin conectarse a ese puerto. Solo el lanzador debe invocar el auxiliar interno de PowerShell. No compartir rutas, registros, archivos, capturas ni identificadores. No se guardan las muestras.

`Repeticion` y `Partida` recogen indicadores declarados por League. `Proceso padre` compara con el cliente identificado en esa instalación. `Version exacta` compara cuatro componentes del archivo con la versión declarada por League cuando ambas están disponibles. La comparación del archivo en disco no acredita la imagen en ejecución. `Desconocido` significa que falta evidencia. Una escucha estable tampoco acredita la propiedad de una conexión TLS futura.

Con resultados iguales, descartar esa combinación para excluir espectador. Si difieren, evaluar la semántica y reproducibilidad por versión, la relación con la apertura solicitada y la comprobación de la instancia antes del primer envío. No habilitar el control con la etiqueta declarada, una tabla o una sola observación. Las comprobaciones de modo del candidato y la validación del instalador siguen pendientes por separado.

### Resultado del contraste en Windows x64

El 23 de diciembre el jugador comunicó estas dos muestras del clon conjunto `fcc3adb9f031e7c0c62ea5f247b8706081d6f7d2` con el ensayo de `667ff31cad7edd0ddba48768d4c6b9c11aa61205`. La PR #96 contiene el mismo diagnóstico en `5d4107c76c0a5425a2da03e76f3d0fc16ac557cb`.

| Muestra indicada | Escucha estable | Repetición | Partida | Fase | Padre | Versión exacta |
|---|---|---|---|---|---|---|
| REPLAY | Sí | Sí | No | None | Cliente | Desconocida |
| ESPECTADOR | Sí | No | Sí | InProgress | Cliente | Desconocida |

Las tres señales del cliente difieren en estas muestras. Tanto la escucha estable como el padre coinciden y no separan los modos. No se deduce el comportamiento de otras versiones ni de una partida jugada. El resultado anterior no distinguía la ausencia de ruta del formato incompleto o la falta de versión del archivo. La prueba vinculada separa esos casos. No se ha medido todavía la correspondencia con el instante de envío de la orden.

## Abrir desde la ficha con el cliente de League iniciado

1. Cierra SoloQ, las partidas y las repeticiones. Deja abierto el cliente de League, con la cuenta del perfil y fuera de cola. Abre `.\.tools\SoloQ.cmd` sin elevación y entra en **Vídeo** en una partida terminada.
2. Pulsa **Abrir repetición**. Si está descargada, League puede abrirla directamente. Si está disponible para descargar, el botón solicita una descarga y espera hasta que el cliente indique que se puede abrir. **Cancelar espera** evita enviar nuevas órdenes. Una descarga aceptada por League puede continuar allí.
3. Comprueba si se abre la partida correcta. El mensaje de solicitud aceptada no garantiza que League haya arrancado el reproductor. Cierra la repetición y pulsa **Terminar revisión oficial**. Comparte solo el mensaje, si se abrió y si hubo descarga. Sin capturas, rutas ni identificadores.
4. Ensayar por separado una repetición ya descargada y otra disponible sin descargar. Si el cliente indica caducidad o incompatibilidad, debe quedar la revisión por texto. Cuando la disponibilidad sea incierta, conservar la posibilidad de reintentar o usar la preparación manual de abajo.

En el candidato el host utiliza exclusivamente la sesión local del cliente abierto, con TLS de Riot y comprobación del propietario de la conexión antes de transmitir. No se piden datos de inicio de sesión al jugador. El host compara la región y el Riot ID completo, comprueba los estados del cliente antes de solicitar cambios, conserva la API sin modificar durante la descarga y limita la espera a 32 lecturas y un máximo global de 90 segundos. La aplicación no abre ejecutables de League ni consulta la partida en curso.

### Nota para el portal de Riot

La [documentación de League Client API](https://developer.riotgames.com/docs/lol#league-client-api) pide declarar operaciones y finalidad. El [esquema comunitario](https://www.mingweisamuel.com/lcu-schema/lcu/openapi.json) y el [índice de rutas](https://lcu.kebs.dev/) son referencias de implementación sujetas a cambios. El estado general del producto no confirma revisión de estas operaciones. Texto preparado para añadir a la ficha del producto, pendiente de envío por el responsable.

> SoloQ Lab is a private Windows app for reviewing my completed matches. On an explicit request to open a replay, the local host checks the signed-in League client with GET /riotclient/region-locale, /lol-summoner/v1/current-summoner, /lol-gameflow/v1/gameflow-phase and /lol-replays/v1/configuration. It compares the profile and checks that the client is idle. It uses GET /lol-replays/v1/metadata/{gameId}, POST /lol-replays/v2/metadata/{gameId}/create if metadata is absent, and POST /lol-replays/v1/rofls/{gameId}/download and /watch as needed. The client handles the file and launches the replay. The app briefly checks the same replay configuration endpoint for the transition to replay mode. On an explicit connection check after a confirmed launch, it reads that configuration and gameflow phase before and after a TLS-only game connection to compare the client, process start and game version. After an explicit link request for a replay launched by the app, the host rechecks replay configuration and gameflow phase around each local Replay API request. It uses GET /replay/playback to read the clock. After the user confirms the match, it can poll the clock and use POST /replay/playback for user-requested pause, resume and seek actions. A separate opt-in diagnostic compares the replay flags and gameflow phase twice in a downloaded replay or spectator session. It reads no participant information and never connects to the game. The app temporarily enables EnableReplayApi in game.cfg if needed and restores the previous setting after review. Local client credentials stay in the host. This flow does not automate gameplay or provide live assistance.

### Primera apertura desde SoloQ Lab

El 23 de diciembre de 2026 el jugador probó el candidato conjunto de Windows x64 `62e0f63ba0d61bdf6c47ff80f79000b06800dfd0` con el código de apertura de `3cf74b3e707b39f080a56ac8512c27ffec74a8a3`. League aceptó la solicitud y el jugador confirmó que se abrió la repetición correcta, ya descargada. Tras terminar, la ficha informó de la restauración. En esa versión el mensaje acreditaba la aceptación. No se midieron los indicadores posteriores a la solicitud ni una descarga real. En ese perfil no quedaban otras SoloQ disponibles sin descargar. No borrar archivos ni incorporar Flex al historial de entrenamiento para forzar la prueba.

La siguiente versión comprueba hasta cinco veces GET /lol-replays/v1/configuration durante los diez segundos posteriores a la aceptación. Distingue la señal del cliente con versión estable de un estado ausente o contradictorio. Se compara la versión que informa el cliente antes y después, sin acreditar la versión del ejecutable ni su identidad. No se envía HTTP al juego.

### Reproducción indicada por el cliente tras abrir

En el candidato conjunto de Windows x64 `8d3ca5a709a4a242192e3f98edaa7f38d3bcb80d`, con la lógica de `d104ab73137821eec7615078fa89dd8cd4607ee1` de la PR #96, el jugador obtuvo «League indica que está reproduciendo una repetición. Comprueba que sea la partida elegida. El control sigue desactivado». La solicitud correspondía a la misma SoloQ ya descargada de la prueba anterior.

Ese mensaje requiere una transición de ambos indicadores inactivos a `isPlayingReplay=true` e `isPlayingGame=false` con `gameVersion` presente y sin cambios en el mismo cliente. La aplicación no muestra la versión, el PID ni la identidad del jugador. La señal procede del cliente de League. El proceso que atiende la API del juego en el puerto 2999 es distinto. La comprobación de TLS anterior no se puede atribuir a este arranque. No se verificó la identidad del proceso del juego durante la transición ni la ausencia de esa combinación en un espectador en directo.

Para reanudar, contrastar la semántica con una señal discriminante de espectador y diseñar el vínculo entre la solicitud de la partida terminada, el arranque nuevo del juego y el propietario de cada conexión. Revalidar la misma instancia inmediatamente antes del envío. No repetir la apertura de la misma descarga como prueba de exclusión. No usar inferencias, capturas ni comandos al reproductor para investigar el modo.

### Descarga y apertura desde una segunda cuenta

El 23 de diciembre de 2026 el jugador probó una SoloQ sin descargar de otra cuenta de ADC en el clon conjunto de Windows x64 `4890983a53f4d2be6364bc2f2c84d6fca55ca810`. El código de apertura era el de `8d3ca5a709a4a242192e3f98edaa7f38d3bcb80d`, correspondiente a `d104ab73137821eec7615078fa89dd8cd4607ee1` de la PR #96.

El jugador confirmó que **Abrir repetición** descargó y abrió la partida. La ficha mostró la misma indicación de reproducción del cliente y, al terminar, «Ajuste de League restaurado». El control siguió desactivado. Se registra un solo ensayo. No se midió el número de solicitudes en el cliente real ni se volvió a leer el archivo de configuración. La comprobación de una sola orden de descarga por acción corresponde al ensayo automatizado.

### Repetición incompatible en Windows

En la misma sesión de pruebas del 23 de diciembre, con el mismo código del candidato de Windows x64, el jugador intentó abrir una partida antigua desde SoloQ Lab. La ficha respondió «La repetición no es compatible con esta versión de League. Puedes revisar la partida por texto». Esta observación acredita el aviso de incompatibilidad. El caso de caducidad o ausencia (`missingOrExpired`) y el estado desconocido se probaron por separado con respuestas simuladas.

### Límites del esquema para identificar al espectador

El 23 de diciembre, en Linux x64 con Node 22.23.4, se contrastaron las respuestas declaradas en el [esquema comunitario de League Client API](https://www.mingweisamuel.com/lcu-schema/lcu/openapi.json) usado para la apertura, SHA-256 `f0378fd40c1c95a0353ee075f3205ad01e347eef1aae1aa660ee471cafc63d3d`. La revisión se hizo sobre el archivo local sin consultar otra ruta en el equipo del jugador.

- La configuración de repeticiones declara los dos indicadores observados, sin PID ni indicador específico de espectador. La fase de juego carece de valores separados para espectador y repetición.
- En el esquema de sesión de juego, `gameClient` declara si el juego se está ejecutando y si es visible, sin PID ni modo de reproducción. `gameData` incluye la opción de permitir espectadores, que no identifica al usuario como espectador. La sesión contiene además datos ajenos a esta comprobación. Se descarta añadir esa consulta para resolver 2.1.
- La [Replay API de Riot](https://developer.riotgames.com/docs/lol#replay-api) describe el proceso en `GET /replay/game`. Esa consulta ya requiere HTTP al juego y no sirve como comprobación previa al primer envío.

## Preparación automática en el candidato

Desde el 23 de diciembre de 2026 este procedimiento sustituye las pruebas de edición manual. La [Replay API de Riot](https://developer.riotgames.com/docs/lol#replay-api) documenta la opción en General. La gestión temporal y la recuperación son decisiones de SoloQ. El estado general del producto no confirma que Riot haya revisado esta función.

1. Con cuenta estándar de Windows x64, cierra SoloQ y cualquier partida o repetición. Puede quedar abierto el cliente. Abre `.\.tools\SoloQ.cmd` y entra en **Vídeo** en una partida terminada del perfil activo.
2. Para abrir por tu cuenta desde League, pulsa **Preparar para abrir manualmente**. Si la opción ya estaba activa, debe conservarse. Si faltaba o estaba desactivada, SoloQ la activa temporalmente. Ante un error, comparte solo el mensaje. No edites la configuración ni eleves permisos.
3. Tras confirmar la preparación, deja la ficha abierta y abre la repetición descargada en League. Para el ensayo de contrato, ejecuta `node experiments/desktop-replay/schema.mjs` con Node 22.23 en Windows x64. En el clon del ensayo se puede usar `.\.tools\ReplaySchema.cmd`. Confirma con REPLAY únicamente si estás viendo una repetición descargada. El diagnóstico externo consulta solo el [esquema OpenAPI](https://developer.riotgames.com/docs/lol#game-client-api_swagger) tras verificar el proceso, la escucha, TLS y el propietario de la conexión. Comparte solo el resumen o la etapa.
4. Cierra la repetición y pulsa **Terminar revisión oficial**. Comprueba que se restauró o conservó el ajuste. Si sales antes de cerrar la repetición, SoloQ aplaza la restauración y vuelve a intentarlo mientras sigue abierto o al arrancar de nuevo. Ante conflicto, no sobrescribe la clave.

El candidato utiliza la instalación predeterminada o una raíz local preconfigurada por el entorno de ensayo en `.tools/league-install.txt`, fuera de Git. La interfaz no recibe rutas. El instalador no incorpora esta prueba. La gestión de la opción no arranca League ni acredita el modo, la versión o la partida. El control permanece desactivado.

### Primera observación de OpenAPI

En Windows, antes de la preparación automática, el jugador obtuvo OpenAPI v3 sin GET de game o playback, sin POST de playback y con cero rutas adicionales de replay detectadas. El prototipo aislado aún no tenía SHA y no midió el ajuste efectivo. El resultado es compatible con una API desactivada, pero por sí solo no identifica la causa. Se contrastó el esquema después de preparar la opción y abrir de nuevo la repetición.

### Resultado de preparación y contrato en Windows

El 23 de diciembre, en el clon conjunto de ensayo `eb9610f40028f38898fe352a1c55ec6aa69f73a3` de Windows x64, el jugador comunicó `EnableReplayApi = 1` durante la revisión. El diagnóstico externo leyó OpenAPI v3. La ficha terminó con «Ajuste de League restaurado». El clon comparte el gestor y diagnóstico con `2aee794d7ba1ae3f157833ab91f4b0f5af63c7e4` de la PR #96. La prueba corresponde al candidato del clon, no al instalador ni al artefacto de CI.

| Operación declarada | Propiedades reconocidas | Otras propiedades |
| --- | --- | --- |
| GET game | processID | 0 |
| GET playback | length, paused, seeking, speed, time | 0 |
| POST playback, entrada | length, paused, seeking, speed, time | 0 |

Tras terminar, una lectura independiente de la configuración real dio `EnableReplayApi = 0`. En el mismo equipo, el jugador obtuvo `Ajustes sinteticos: OK` al ejecutar `node --test experiments/desktop-replay/settings.test.mjs` en la versión compartida por `eb9610f` y `f83d218`. Se probaron siete casos en carpetas temporales con el reemplazo nativo de Windows. Incluyen activación previa, clave ausente, cambios ajenos, enlaces, salida adelantada, cambio de perfil, cierre y recuperación. Los estados de proceso y la interrupción de la aplicación se simularon. El paso de 1 a 0 y el mensaje de la ficha corresponden a la instalación real.

El esquema acredita las declaraciones. No se leyó el estado del juego ni se envió POST. Las propiedades observadas carecen de un identificador de partida o de modo. La confirmación humana de partida solo procede tras acreditar el modo. Se contaron dos rutas de replay adicionales a las cinco [documentadas](https://developer.riotgames.com/docs/lol#replay-api). [League Director](https://github.com/RiotGames/leaguedirector/blob/master/leaguedirector/api.py) utiliza también particles, pero el recuento no identifica esas rutas. El diagnóstico posterior resume también las propiedades reconocidas de sus declaraciones GET sin llamarlas y sin exponer nombres arbitrarios. Una declaración sin detalle no significa ausencia de datos.

## Situación de la integración

El 21 de diciembre de 2026 se revisaron las [políticas generales de Riot](https://developer.riotgames.com/policies/general), las [políticas de League of Legends](https://developer.riotgames.com/docs/lol#game-policy) y la [Replay API](https://developer.riotgames.com/docs/lol#replay-api). Riot pide registrar el producto y auditar los cambios en el Developer Portal.

El responsable comunicó que actualizó la descripción y que el producto seguía apareciendo como `Approved`. El estado observado corresponde al producto. Sigue pendiente confirmar si Riot ya revisó los cambios de reproducción e imágenes. Consultar los [mensajes de la aplicación en el portal](https://developer.riotgames.com/docs/portal) y registrar únicamente el alcance y la fecha de la respuesta, sin datos de cuenta. Si no queda claro, consultar a Riot desde la ficha.

Texto de referencia preparado para la actualización. El contenido exacto enviado no se ha contrastado con el portal.

> SoloQ Lab is a private, locally hosted Windows application for reviewing my own League of Legends accounts after matches. I use match history, statistics, training goals and coaching notes. An optional setting checks for recently completed matches through Match-V5 when SoloQ Lab regains focus after at least one minute away. That check does not monitor the game process.
>
> I am requesting review of a separate optional feature for completed matches. I manually open a downloaded replay and link it to a saved match. SoloQ Lab would use the local Game Client Replay API (GET and POST /replay/playback) to read playback time, pause, resume and seek to moments I choose. If replay mode cannot be verified, controls stay disabled. Closing a linked replay must not trigger match synchronization.
>
> Coaching questions use text and post-match evidence. A proposed optional extension would let me select up to three still images of the verified replay window, review them and explicitly send the selected images with my question to OpenAI through my local Codex bridge. SoloQ Lab would keep images in memory only. Provider processing is separate. There is no continuous recording, game memory access, gameplay automation, live assistance or League Client API access.

## Preparación local sin conexión

1. Con una cuenta estándar de Windows y League of Legends abierto, selecciona una repetición descargada de una partida terminada guardada en el perfil. Cualquier posición sirve. Abre la repetición desde el cliente.
2. En PowerShell sin elevar permisos, desde la raíz del repositorio ejecuta `./desktop/check-replay.ps1`. Si el juego está en otro disco, añade `-GameConfig 'D:\Riot Games\League of Legends\Config\game.cfg'` con tu ubicación local. El diagnóstico lee la opción de configuración y comprueba la escucha local IPv4. No envía solicitudes ni modifica archivos. Basta comunicar los cuatro valores que muestra.
3. Un valor ausente o 0 indica que falta la opción explícita. Usa la [preparación automática](#preparación-automática-en-el-candidato). La activación en el producto mantiene sus requisitos de revisión. La presencia de un puerto abierto no acredita una repetición.

## Criterios para activar y probar

- Registrar la auditoría del producto y la versión probada. Verificar la [raíz de Riot](https://developer.riotgames.com/docs/lol#game-client-api_root-certificatessl-errors) y la identidad TLS de 127.0.0.1. Nunca desactivar la validación ni instalar confianza global.
- Incorporar un verificador Windows de modo, compatibilidad e instancia que identifique al propietario de la conexión TLS antes de enviar HTTP. Comprobar que la sesión sigue siendo la misma tras la operación. Sin señal fiable de modo, mantener el bloqueo. Si hace falta otra API, revisar primero el diseño y la ficha de Riot. La confirmación manual solo cubre la ausencia del identificador de partida.
- Solo entonces incluir el adaptador, replay.mjs y replay-frames.mjs en el paquete y registrar SOLOQ_REPLAY en el servicio persistente durante su vida útil. Retirarlo y cancelar el vínculo al finalizar. Hasta entonces el paquete carece de ese acceso. WebView2 sigue limitado al origen local.
- Ensayar API desactivada, certificado erróneo, partida diferente, sesión en curso, pérdida de conexión y cambio de perfil. Comprobar que no hay control ni captura y sigue disponible el marcado manual. Con repetición verificada, probar identificación automática y manual, pausa, avance, reanudación, salto a una sugerencia y marcado de 12:34 sin evento. Comparar con el reloj de juego aunque el VOD tenga desfase.
- Con actualización al volver activada, permanecer más de un minuto fuera, cerrar la repetición y volver. Contar cero solicitudes de historial, reintentos y turnos del Coach. Registrar SHA, versión de Windows y del cliente, resultado y contadores agregados sin claves, nombres, rutas locales, imágenes ni identificadores reales. Repetir con otra salida ordinaria para verificar que la preferencia del usuario sigue activa.

## Comprobación inicial del responsable

El 21 de diciembre de 2026, con una repetición de mid descargada, el responsable comunicó `EnableReplayApi = 0` y `EscuchaLocal2999 = True` tras consultar la configuración y los listeners de Windows desde PowerShell. La opción figuraba desactivada aunque había un servicio escuchando. Esta observación externa no ejecutó la aplicación ni probó el certificado, el modo, la identidad de la partida o los controles. No se asigna a un SHA del producto. No se necesita una partida de una posición concreta.

Para repetir la comprobación sin clonar el repositorio, abre PowerShell sin elevar permisos y pega este bloque. Ajusta la primera línea si el juego está instalado en otra ubicación. Comunica únicamente los dos valores. La comprobación no cambia la configuración.

```powershell
$cfg = 'C:\Riot Games\League of Legends\Config\game.cfg'
$valor = 'No se encontró game.cfg'
if (Test-Path -LiteralPath $cfg) {
    $valor = 'Ausente'
    $general = $false
    foreach ($linea in (Get-Content -LiteralPath $cfg)) {
        if ($linea -match '^\s*\[') {
            $general = $linea -match '^\s*\[General\]\s*$'
        } elseif ($general -and $linea -match '^\s*EnableReplayApi\s*=\s*(0|1)\s*$') {
            $valor = $Matches[1]
        }
    }
}
$tcp = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties()
$local = $tcp.GetActiveTcpListeners() | Where-Object {
    $_.Port -eq 2999 -and $_.Address.Equals([Net.IPAddress]::Loopback)
}
[PSCustomObject]@{
    EnableReplayApi = $valor
    EscuchaLocal2999 = [bool]$local
}
```

## Comparar el cliente y la repetición sin activar la API

Desde PowerShell sin elevar permisos, ejecutar el bloque con la repetición abierta y repetirlo tras cerrar solo la repetición, manteniendo el cliente abierto. No iniciar una partida para esta prueba. Si el sistema impide consultar la escucha, registrar el resultado como desconocido. Compartir solo los cuatro campos. El diagnóstico no conecta al puerto ni expone títulos, identificadores o argumentos de proceso.

```powershell
& {
    $juego = @(Get-Process -Name 'League of Legends' -ErrorAction SilentlyContinue)
    $puerto = @(Get-NetTCPConnection -State Listen -ErrorAction Stop |
        Where-Object { $_.LocalAddress -eq '127.0.0.1' -and $_.LocalPort -eq 2999 })
    $unico = $juego.Count -eq 1
    [PSCustomObject]@{
        ProcesosJuego = $juego.Count
        Escuchas2999 = $puerto.Count
        MismoProceso = if ($unico -and $puerto.Count -eq 1) {
            $juego[0].Id -eq $puerto[0].OwningProcess
        } else { 'Desconocido' }
        IndicioEnTitulo = if ($unico -and $juego[0].MainWindowTitle) {
            $juego[0].MainWindowTitle -match 'replay|repetici[oó]n'
        } else { 'Desconocido' }
    }
}
```

La coincidencia del proceso y una palabra en el título son indicios exploratorios. Ninguno autoriza el control o la captura. La ausencia de una palabra tampoco descarta una repetición. El verificador debe comprobar el modo y la conexión concreta en el momento de la operación.

### Resultado comunicado en Windows el 21 de diciembre de 2026

El responsable ejecutó el diagnóstico en PowerShell en dos momentos. La comprobación previa indicaba `EnableReplayApi=0`. La referencia del protocolo es `8a2c28b`. Las lecturas corresponden al equipo del jugador, sin ejecutar una compilación de SoloQ Lab como parte del diagnóstico.

| Estado de la repetición | Procesos del juego | Escuchas en 127.0.0.1:2999 | Mismo proceso | Indicio en el título |
| --- | ---: | ---: | --- | --- |
| Abierta | 1 | 1 | Sí | No |
| Cerrada | 0 | 0 | Desconocido | Desconocido |

En este ensayo, al cerrar la repetición desaparecieron tanto el proceso observado como la escucha local. Los dos ceros son recuentos válidos. Sin proceso no se pudo comparar el propietario de la escucha ni consultar el título. Con la repetición abierta, el título no contenía las palabras buscadas.

La pérdida del proceso o de la conexión puede invalidar un vínculo existente. Su presencia por sí sola no distingue una repetición de una partida en curso. Sigue pendiente verificar el modo por una señal independiente y comprobar el certificado y la instancia antes del control (2.1). Para 2.2 falta medir las consultas de historial y los turnos del Coach al regresar tras más de un minuto con una repetición vinculada. Este diagnóstico no midió esas solicitudes.

## Comprobar el origen de la repetición sin usar el puerto

El 21 de diciembre de 2026 el responsable confirmó que Riot aún no había respondido y pidió continuar el desarrollo. La autorización del responsable permite avanzar con la implementación y las pruebas. La respuesta del portal sigue pendiente. La [referencia de reproducción](https://developer.riotgames.com/docs/lol#replay-api) describe tiempo y pausa en playback sin garantizar un indicador de modo. Se mantiene el límite de acceso de la propuesta.

### Primera lectura del origen

Con el diagnóstico de `5a62d9e`, el responsable comunicó el 21 de diciembre de 2026 una instancia estable y una ventana principal presente. ArchivoRofl, NombreConRegionYNumero y VersionJuego quedaron como Desconocido. El bloque anterior consultaba la versión antes de analizar la línea de inicio dentro del mismo try. Una excepción al consultar la versión podía omitir ambos análisis. También es posible que no hubiera datos legibles. La lectura no prueba ausencia de archivo ni confirma el modo. El SHA identifica el protocolo y no una compilación del producto.

### Repetir con lecturas independientes

Con una repetición descargada abierta desde el cliente, pega este bloque en PowerShell sin elevar permisos. No requiere clonar el repositorio ni cambiar game.cfg. Se consulta localmente la línea de inicio del único proceso del juego para determinar si contiene una referencia a un archivo de repetición. Puede contener información privada. No compartas la línea de inicio, una transcripción ni capturas de la consola. Comunica únicamente los campos del resultado. No hace falta abrir una partida en curso.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $cuenta = [Security.Principal.WindowsIdentity]::GetCurrent()
    $usuario = [Security.Principal.WindowsPrincipal]::new($cuenta)
    if ($usuario.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Abre PowerShell sin elevar los permisos.'
    }
    $salida = [ordered]@{
        InstanciaEstable = 'Desconocido'
        LineaInicio = 'Desconocido'
        ArchivoRofl = 'Desconocido'
        NombreConRegionYNumero = 'Desconocido'
        VersionJuego = 'Desconocido'
    }
    try {
        $juegos = @(Get-Process -Name 'League of Legends')
        if ($juegos.Count -ne 1) { return }
        $juego = $juegos[0]
        $inicio = $juego.StartTime
        $filtro = "ProcessId = $($juego.Id) AND Name = 'League of Legends.exe'"
        try {
            $datos = @(Get-CimInstance -ClassName Win32_Process -Filter $filtro -Property CommandLine)
            if ($datos.Count -ne 1) {
                $salida.LineaInicio = 'Sin resultado unico'
            } elseif ([string]::IsNullOrWhiteSpace($datos[0].CommandLine)) {
                $salida.LineaInicio = 'Vacia o inaccesible'
            } else {
                $salida.LineaInicio = 'Legible'
                $salida.ArchivoRofl = $datos[0].CommandLine -match '\.rofl(?="|\s|$)'
                $salida.NombreConRegionYNumero = $datos[0].CommandLine -match '(?:^|[\\/"\s])[a-z]{2,5}\d?[-_]\d+\.rofl(?="|\s|$)'
            }
        } catch {
            $salida.LineaInicio = 'Error de lectura'
        } finally {
            $datos = $null
        }
        try {
            $v = $juego.MainModule.FileVersionInfo
            if ($v -and $v.FileMajorPart -gt 0) {
                $salida.VersionJuego = "$($v.FileMajorPart).$($v.FileMinorPart).$($v.FileBuildPart).$($v.FilePrivatePart)"
            }
        } catch {
            $salida.VersionJuego = 'Error de lectura'
        }
        $juego.Refresh()
        $salida.InstanciaEstable = !$juego.HasExited -and $juego.StartTime -eq $inicio
    } catch {
        $salida.InstanciaEstable = 'Desconocido'
    } finally {
        if ($salida.InstanciaEstable -isnot [bool] -or !$salida.InstanciaEstable) {
            foreach ($campo in 'LineaInicio','ArchivoRofl','NombreConRegionYNumero','VersionJuego') {
                $salida[$campo] = 'Desconocido'
            }
        }
        [PSCustomObject]$salida
    }
}
```

Solo interpretar los indicadores de archivo cuando la instancia sea estable y LineaInicio sea Legible. Si la línea está vacía o inaccesible, mantener ambos indicadores como desconocidos y descartar esta vía para esa configuración. No elevar permisos.

El resultado orienta el siguiente ensayo. Una referencia a un archivo no acredita que el cliente esté reproduciéndolo. Una ventana principal tampoco acredita que muestre la repetición. Si falta la referencia, no se puede deducir la partida de esta señal. Si aparece, contrastar en dos repeticiones distintas antes de diseñar el verificador. El bloque no inicia conexiones, capturas ni consultas al Coach. Queda pendiente su ejecución en Windows con cuenta estándar.

### Segunda lectura del origen

Con el protocolo de `82f3c63`, el responsable comunicó el 21 de diciembre de 2026 una instancia estable y una línea de inicio vacía o inaccesible. ArchivoRofl, NombreConRegionYNumero y VersionJuego quedaron como Desconocido. Se descarta la línea de inicio como señal del modo en este equipo. No se puede concluir si Windows denegó el acceso o faltaba el valor. No repetir esa consulta ni elevar permisos. El SHA identifica el diagnóstico.

## Comprobar TLS sin consultar la reproducción

Abre una repetición descargada de una partida terminada. Deja game.cfg como está. Pega el bloque completo en una ventana nueva de PowerShell sin permisos de administrador. Comunica únicamente los cinco campos de salida. Si una política de Windows impide la ejecución, indica la etapa y conserva esa política.

El bloque descarga por HTTPS la [raíz pública de Riot](https://static.developer.riotgames.com/docs/lol/riotgames.pem) enlazada en la [documentación del cliente](https://developer.riotgames.com/docs/lol#game-client-api_root-certificatessl-errors). Contrasta su huella SHA-256 sobre el certificado DER con la observada el 21 de diciembre de 2026. Abre una conexión TCP a 127.0.0.1:2999 y comprueba el propietario del extremo servidor antes de iniciar TLS. No envía HTTP al juego ni lee argumentos, imágenes o datos de partida. Windows también puede consultar emisores durante la validación. No instala certificados ni modifica la configuración de confianza del sistema.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $cuenta = [Security.Principal.WindowsIdentity]::GetCurrent()
    $usuario = [Security.Principal.WindowsPrincipal]::new($cuenta)
    if ($usuario.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Usa PowerShell sin elevar permisos.'
    }
    $r = [ordered]@{
        Etapa = 'Proceso'
        InstanciaEstable = 'Desconocido'
        PropietarioLocal = 'Desconocido'
        RaizRiot = 'Desconocido'
        TLS = 'Sin comprobar'
    }
    $tcp = $null
    $inicio = $null
    try {
        $juegos = @(Get-Process -Name 'League of Legends')
        if ($juegos.Count -ne 1) { return }
        $juego = $juegos[0]
        $inicio = $juego.StartTime
        if ($inicio -isnot [datetime] -or $juego.HasExited -ne $false) { return }
        $r.Etapa = 'Raiz publica'
        $pem = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 10 -MaximumRedirection 0 -Uri 'https://static.developer.riotgames.com/docs/lol/riotgames.pem').Content
        if ($pem -is [byte[]]) { $pem = [Text.Encoding]::ASCII.GetString($pem) }
        $der = [Convert]::FromBase64String(($pem -replace '-----(BEGIN|END) CERTIFICATE-----',''))
        $sha = [Security.Cryptography.SHA256]::Create()
        try { $hash = [BitConverter]::ToString($sha.ComputeHash($der)).Replace('-','') }
        finally { $sha.Dispose() }
        $r.RaizRiot = $hash -eq 'CA8C9D325B4CDC464C6C94A585C85E91EC23D40BA5BF3AE2822B951A4A504EA3'
        if (!$r.RaizRiot) { return }
        $r.Etapa = 'Preparar TLS'
        if (!('SoloQReplayTlsV1' -as [type])) {
            Add-Type -TypeDefinition @'
using System;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

public static class SoloQReplayTlsV1 {
    public static string Check(TcpClient tcp, byte[] der) {
        string result = "Fallo TLS";
        using (var root = new X509Certificate2(der))
        using (var ssl = new SslStream(tcp.GetStream(), true,
            delegate(object sender, X509Certificate cert, X509Chain chain, SslPolicyErrors errors) {
                if (cert == null) return false;
                if ((errors & SslPolicyErrors.RemoteCertificateNameMismatch) != 0) {
                    result = "Identidad IP distinta";
                    return false;
                }
                if ((errors & ~SslPolicyErrors.RemoteCertificateChainErrors) != 0) return false;
                result = "Cadena no validada";
                using (var leaf = new X509Certificate2(cert))
                using (var path = new X509Chain()) {
                    path.ChainPolicy.ExtraStore.Add(root);
                    path.ChainPolicy.ApplicationPolicy.Add(new Oid("1.3.6.1.5.5.7.3.1"));
                    path.ChainPolicy.VerificationFlags = X509VerificationFlags.AllowUnknownCertificateAuthority;
                    path.ChainPolicy.RevocationMode = X509RevocationMode.NoCheck;
                    if (!path.Build(leaf)) return false;
                    foreach (var status in path.ChainStatus)
                        if (status.Status != X509ChainStatusFlags.UntrustedRoot) return false;
                    var links = path.ChainElements;
                    return links.Count > 1 && links[links.Count-1].Certificate.GetRawCertDataString()
                        == root.GetRawCertDataString();
                }
            })) {
            ssl.ReadTimeout = 4000;
            ssl.WriteTimeout = 4000;
            try { ssl.AuthenticateAsClient("127.0.0.1"); return "Validado"; }
            catch { return result; }
        }
    }
}
'@
        }
        $r.Etapa = 'Conexion local'
        $tcp = [Net.Sockets.TcpClient]::new()
        if (!$tcp.ConnectAsync([Net.IPAddress]::Loopback, 2999).Wait(3000)) { return }
        $r.Etapa = 'Propietario'
        $puerto = $tcp.Client.LocalEndPoint.Port
        $pares = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 2999 -RemoteAddress '127.0.0.1' -RemotePort $puerto -State Established)
        $r.PropietarioLocal = $pares.Count -eq 1 -and $pares[0].OwningProcess -eq $juego.Id
        $juego.Refresh()
        if (!$r.PropietarioLocal -or $juego.HasExited -ne $false -or $juego.StartTime -ne $inicio) { return }
        $r.Etapa = 'TLS'
        $r.TLS = [SoloQReplayTlsV1]::Check($tcp, $der)
        $r.Etapa = 'Final'
    } catch {
        # No publicar detalles del sistema.
    } finally {
        if ($tcp) { $tcp.Dispose() }
        if ($inicio -is [datetime]) {
            try {
                $juego.Refresh()
                $r.InstanciaEstable = $juego.HasExited -eq $false -and $juego.StartTime -eq $inicio
            } catch { $r.InstanciaEstable = 'Desconocido' }
        }
        [PSCustomObject]$r
    }
}
```

Para interpretar el ensayo se necesitan Etapa Final, instancia estable, propietario local y raíz de Riot verdaderos, y TLS Validado. El diagnóstico comprueba identidad IP, vigencia y cadena hasta la raíz fijada, sin consulta de revocación en línea. El resultado solo corresponde a esa conexión. Una etapa incompleta no demuestra que la API esté desactivada. Un certificado válido tampoco distingue una repetición de una partida en curso. No habilitar controles, capturas ni solicitudes de reproducción con esta prueba.

Prueba sintética en Linux x64 con PowerShell 7.4.19 y un servidor TLS local. El analizador de PowerShell aceptó el bloque. El método de comprobación aceptó una cadena de prueba con la IP correcta, rechazó una raíz distinta y rechazó un certificado para 127.0.0.2. El servidor recibió cero bytes de aplicación en los tres casos. Las consultas de proceso, la propiedad de la conexión y el certificado real del juego siguen pendientes de ensayo en Windows.

### Resultado del ensayo TLS en Windows

El 21 de diciembre de 2026 el responsable comunicó el resultado del protocolo de `3fce1cc` con una repetición abierta.

| Etapa | InstanciaEstable | PropietarioLocal | RaizRiot | TLS |
| --- | --- | --- | --- | --- |
| Final | True | True | True | Validado |

El proceso observado permaneció estable y era propietario del extremo servidor consultado. El diagnóstico validó la raíz fijada y la identidad TLS de 127.0.0.1 en esa conexión. El SHA identifica el bloque de PowerShell. No se ejecutó el transporte de SoloQ Lab como parte del diagnóstico. No se midieron la versión del cliente, la disponibilidad de playback ni el modo de juego. Cada conexión futura debe validarse de nuevo. La tarea 2.1 sigue abierta.

## Comprobar si el juego usa el archivo de repetición

Con la repetición descargada abierta, pega este bloque completo en una ventana nueva de Windows PowerShell sin elevar permisos. Elige el archivo local `.rofl` que estás viendo. Si tienes otra descarga, deja abierta la primera repetición y repite el bloque seleccionando la otra como control. Indica qué resultado corresponde al archivo en reproducción y cuál al otro. Comparte únicamente los cuatro campos de cada salida. No envíes nombres de archivos, rutas, identificadores ni capturas. No cambies game.cfg.

El bloque consulta a [Restart Manager](https://learn.microsoft.com/en-us/windows/win32/api/restartmanager/nf-restartmanager-rmgetlist) los procesos que usan el archivo elegido. Compara el [identificador y la hora de inicio](https://learn.microsoft.com/en-us/windows/win32/api/restartmanager/ns-restartmanager-rm_unique_process) con la única instancia del juego. No solicita cerrar o reiniciar aplicaciones, no lee la memoria del juego ni consulta la API. Windows puede recordar la selección en el historial del selector y [registrar el recurso en el sistema](https://learn.microsoft.com/en-us/windows/win32/api/restartmanager/nf-restartmanager-rmregisterresources). Si el equipo bloquea la consulta, conserva sus restricciones.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $cuenta = [Security.Principal.WindowsIdentity]::GetCurrent()
    $usuario = [Security.Principal.WindowsPrincipal]::new($cuenta)
    if ($usuario.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Usa PowerShell sin elevar permisos.'
    }
    $r = [ordered]@{
        Etapa = 'Preparacion'
        InstanciaEstable = 'Desconocido'
        UsoPorElJuego = 'Desconocido'
        NombreConRegionYNumero = 'Desconocido'
    }
    $selector = $null
    try {
        Add-Type -AssemblyName System.Windows.Forms
        if (!('SoloQRoflV1' -as [type])) {
            Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class SoloQRoflV1 {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct Info {
        public uint pid, low, high;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string app;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string service;
        public uint type, status, session, restartable;
    }
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    static extern int RmStartSession(out uint session, uint flags, StringBuilder key);
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    static extern int RmRegisterResources(uint session, uint count, string[] paths,
        uint apps, IntPtr processes, uint services, IntPtr names);
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("rstrtmgr.dll", ExactSpelling = true)]
    static extern int RmGetList(uint session, out uint needed, ref uint count,
        [Out] Info[] list, ref uint reasons);
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("rstrtmgr.dll", ExactSpelling = true)]
    static extern int RmEndSession(uint session);

    public static bool Matches(Info info, int pid, long start) {
        return info.pid == pid && (((long)info.high << 32) | info.low) == start;
    }
    public static string Check(string path, int pid, long start) {
        uint session;
        if (Marshal.SizeOf(typeof(Info)) != 668 ||
            RmStartSession(out session, 0, new StringBuilder(33)) != 0) return "Desconocido";
        try {
            if (RmRegisterResources(session, 1, new string[] {path},
                0, IntPtr.Zero, 0, IntPtr.Zero) != 0) return "Desconocido";
            uint needed, count = 64, reasons = 0;
            var list = new Info[count];
            if (RmGetList(session, out needed, ref count, list, ref reasons) != 0 ||
                count > list.Length) return "Desconocido";
            for (int i = 0; i < count; i++)
                if (Matches(list[i], pid, start)) return "Observado";
            return "No observado";
        } finally { RmEndSession(session); }
    }
}
'@
        }
        $r.Etapa = 'Seleccion'
        $selector = [Windows.Forms.OpenFileDialog]::new()
        $selector.Title = 'Selecciona la repeticion local que estas viendo'
        $selector.Filter = 'Repeticiones (*.rofl)|*.rofl'
        $selector.RestoreDirectory = $true
        $selector.DereferenceLinks = $false
        if ($selector.PSObject.Properties['AddToRecent']) { $selector.AddToRecent = $false }
        function Test-SoloQLocalPath([string]$path) {
            if ($path -notmatch '^[A-Za-z]:\\[^:]+$' -or
                [IO.DriveInfo]::new($path.Substring(0,3)).DriveType -ne 'Fixed') { return $false }
            $part = $path.Substring(0,3)
            foreach ($name in $path.Substring(3).Split('\')) {
                if (!$name -or $name -in @('.','..')) { return $false }
                $part = [IO.Path]::Combine($part, $name)
                if (![IO.File]::Exists($part) -and ![IO.Directory]::Exists($part)) { return $false }
                if ([IO.File]::GetAttributes($part) -band [IO.FileAttributes]::ReparsePoint) { return $false }
            }
            return $true
        }
        $docs = [Environment]::GetFolderPath('MyDocuments','DoNotVerify')
        if ($docs) {
            $carpeta = [IO.Path]::Combine($docs, 'League of Legends\Replays')
            if (Test-SoloQLocalPath $carpeta) { $selector.InitialDirectory = $carpeta }
        }
        if ($selector.ShowDialog() -ne [Windows.Forms.DialogResult]::OK) { return }
        $ruta = $selector.FileName
        if ($ruta -notmatch '\.rofl$' -or !(Test-SoloQLocalPath $ruta)) { return }
        $archivo = Get-Item -LiteralPath $ruta
        if ($archivo.PSIsContainer -or ($archivo.Attributes -band [IO.FileAttributes]::ReparsePoint)) { return }
        $r.NombreConRegionYNumero = $archivo.Name -match '^[a-z]{2,5}\d?[-_]\d+\.rofl$'
        $r.Etapa = 'Proceso'
        $juegos = @(Get-Process -Name 'League of Legends')
        if ($juegos.Count -ne 1) { return }
        $juego = $juegos[0]
        $inicio = $juego.StartTime
        if ($inicio -isnot [datetime] -or $juego.HasExited -ne $false) { return }
        $r.Etapa = 'Consulta'
        $uso = [SoloQRoflV1]::Check($ruta, $juego.Id, $inicio.ToFileTimeUtc())
        $juego.Refresh()
        $r.InstanciaEstable = $juego.HasExited -eq $false -and $juego.StartTime -eq $inicio
        if ($r.InstanciaEstable) { $r.UsoPorElJuego = $uso }
        $r.Etapa = 'Final'
    } catch {
        # No mostrar detalles del equipo.
    } finally {
        if ($selector) { $selector.Dispose() }
        [PSCustomObject]$r
    }
}
```

- **Observado** indica que Windows relacionó la instancia del juego con el archivo en ese momento. Se espera ese resultado para la repetición abierta y **No observado** para la otra.
- **No observado** indica que la consulta terminó sin hallar esa asociación. El juego podría haber cerrado el archivo después de cargarlo. No demuestra una partida en curso.
- **Desconocido** indica que falta evidencia, por ejemplo si Windows no pudo completar la consulta o cambió el proceso. El indicador de nombre solo describe el formato del archivo elegido.

Esta prueba explora una señal de modo. Ningún resultado autoriza el control ni la captura por sí solo. Si la asociación distingue los dos archivos, comprobar su continuidad tras un salto de reproducción y la invalidación al cerrar antes de proponerla para el adaptador. Si no distingue los archivos, conservar el bloqueo y descartar esta señal como verificador único.

En Linux x64 con PowerShell 7.4.19 se validaron la sintaxis, la compilación del código integrado, el tamaño de la estructura de proceso (668 bytes) y tres casos sintéticos de coincidencia, proceso distinto y hora de inicio distinta. El selector y la consulta real a Restart Manager requieren Windows.

### Resultado con dos archivos

El 21 de diciembre de 2026 el responsable ejecutó el protocolo de `ed1dcaf` en Windows. Primero seleccionó el archivo de la repetición abierta. Después seleccionó otra descarga mientras seguía abierta la primera.

| Archivo seleccionado | Etapa | InstanciaEstable | UsoPorElJuego | NombreConRegionYNumero |
| --- | --- | --- | --- | --- |
| Repetición abierta | Final | True | No observado | True |
| Otra descarga | Final | True | No observado | True |

El resultado fue idéntico. En este equipo se descarta Restart Manager para identificar el modo o la partida. El formato del nombre tampoco discrimina los archivos. No se conoce el motivo por el que Windows no informó del uso del archivo abierto. No repetir el ensayo de archivos.

## Ensayo manual de pausa y retroceso

**Solo para una repetición descargada de una partida terminada que ya estás viendo en el reproductor oficial.** Nunca durante una partida en curso, en modo espectador ni si tienes dudas sobre la sesión. El ensayo es independiente del producto. No habilita el adaptador, no envía órdenes y no determina el modo automáticamente.

1. En la primera prueba histórica se esperaba `EnableReplayApi=0`. En el reproductor de League of Legends, avanza hasta 03:00 o más y pausa. Espera a que termine el salto.
2. En una ventana nueva de Windows PowerShell sin elevar permisos, pega el bloque completo. Escribe `REPLAY` cuando lo pida para autorizar una lectura del reloj. Si termina con un código HTTP, comparte solo ese código. Un rechazo con la opción desactivada es un resultado útil.
3. Solo si aparece la segunda pregunta, vuelve al mismo reproductor, retrocede aproximadamente un minuto y deja la repetición pausada. Espera a que se estabilice el reloj. Vuelve a PowerShell y escribe `LISTO`. Cualquier otra respuesta cancela la segunda lectura. No cambies de repetición durante el ensayo.
4. Si hay un error, comparte solo Etapa, Paso y Socket. Si el bloque termina con un código HTTP o los indicadores del reloj, comparte únicamente esa salida resumida. No copies el cuerpo de la respuesta, rutas, capturas ni datos de cuenta. Ante un error no eleves permisos ni desactives la validación TLS.

La [Replay API de Riot](https://developer.riotgames.com/docs/lol#replay-api) documenta la consulta del tiempo y la pausa. [League Director](https://github.com/RiotGames/leaguedirector/blob/master/leaguedirector/api.py) también usa la velocidad. Se descargará la raíz pública por HTTPS. El bloque usa los mismos límites de confianza del diagnóstico TLS anterior, sin comprobación de revocación en línea. Windows puede consultar emisores. Cada lectura comprueba por separado la instancia, el propietario del socket, la dirección y el certificado. Al juego se envía exclusivamente un GET de `/replay/playback` por lectura, sin redirecciones ni reintentos. Se aceptan respuestas de menos de 16 KiB, con longitud explícita para HTTP 200 y sin codificación de transferencia.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $cuenta = [Security.Principal.WindowsIdentity]::GetCurrent()
    $usuario = [Security.Principal.WindowsPrincipal]::new($cuenta)
    if ($usuario.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Usa PowerShell sin elevar permisos.'
    }
    if ((Read-Host 'Solo repeticion descargada de partida terminada. Escribe REPLAY para leer el reloj') -cne 'REPLAY') { return }
    $paso = [Text.StringBuilder]::new()
    $etapa = 'Proceso'
    try {
        $juegos = @(Get-Process -Name 'League of Legends')
        if ($juegos.Count -ne 1) { throw 'Proceso' }
        $juego = $juegos[0]
        $inicio = $juego.StartTime
        if ($inicio -isnot [datetime] -or $juego.HasExited -ne $false) { throw 'Proceso' }
        $etapa = 'Raiz publica'
        $pem = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 10 -MaximumRedirection 0 -Uri 'https://static.developer.riotgames.com/docs/lol/riotgames.pem').Content
        if ($pem -is [byte[]]) { $pem = [Text.Encoding]::ASCII.GetString($pem) }
        $der = [Convert]::FromBase64String(($pem -replace '-----(BEGIN|END) CERTIFICATE-----',''))
        $sha = [Security.Cryptography.SHA256]::Create()
        try { $hash = [BitConverter]::ToString($sha.ComputeHash($der)).Replace('-','') }
        finally { $sha.Dispose() }
        $raiz = $hash -eq 'CA8C9D325B4CDC464C6C94A585C85E91EC23D40BA5BF3AE2822B951A4A504EA3'
        if (!$raiz) { throw 'Raiz' }
        $etapa = 'Preparar TLS'
        if (!('SoloQReplayClockV2' -as [type])) {
            Add-Type -TypeDefinition @'
using System;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
public static class SoloQReplayClockV2 {
    public static string Read(TcpClient tcp, byte[] der, System.Diagnostics.Process game, long start, System.Text.StringBuilder step) {
        step.Clear().Append("TLS");
        using (var root = new X509Certificate2(der))
        using (var ssl = new SslStream(tcp.GetStream(), true,
            delegate(object sender, X509Certificate cert, X509Chain chain, SslPolicyErrors errors) {
                if (cert == null) return false;
                if ((errors & SslPolicyErrors.RemoteCertificateNameMismatch) != 0) {
                    return false;
                }
                if ((errors & ~SslPolicyErrors.RemoteCertificateChainErrors) != 0) return false;
                using (var leaf = new X509Certificate2(cert))
                using (var path = new X509Chain()) {
                    path.ChainPolicy.ExtraStore.Add(root);
                    path.ChainPolicy.ApplicationPolicy.Add(new Oid("1.3.6.1.5.5.7.3.1"));
                    path.ChainPolicy.VerificationFlags = X509VerificationFlags.AllowUnknownCertificateAuthority;
                    path.ChainPolicy.RevocationMode = X509RevocationMode.NoCheck;
                    if (!path.Build(leaf)) return false;
                    foreach (var status in path.ChainStatus)
                        if (status.Status != X509ChainStatusFlags.UntrustedRoot) return false;
                    var links = path.ChainElements;
                    return links.Count > 1 && links[links.Count-1].Certificate.GetRawCertDataString()
                        == root.GetRawCertDataString();
                }
            })) {
            ssl.ReadTimeout = 4000;
            ssl.WriteTimeout = 4000;
            ssl.AuthenticateAsClient("127.0.0.1");
            step.Clear().Append("Instancia");
            game.Refresh();
            if (game.HasExited || game.StartTime.ToFileTimeUtc() != start)
                throw new InvalidOperationException();
            byte[] request = System.Text.Encoding.ASCII.GetBytes(
                "GET /replay/playback HTTP/1.1\r\nHost: 127.0.0.1:2999\r\nConnection: close\r\n\r\n");
            step.Clear().Append("Envio");
            ssl.Write(request, 0, request.Length);
            step.Clear().Append("Cabeceras");
            var timer = System.Diagnostics.Stopwatch.StartNew();
            byte[] buffer = new byte[16384];
            int size = 0, expected = -1;
            while (size < buffer.Length && timer.ElapsedMilliseconds < 5000) {
                ssl.ReadTimeout = Math.Max(1, Math.Min(4000, 5000 - (int)timer.ElapsedMilliseconds));
                int n = ssl.Read(buffer, size, buffer.Length - size);
                if (timer.ElapsedMilliseconds >= 5000) break;
                if (n == 0) break;
                size += n;
                if (expected < 0) {
                    int end = -1;
                    for (int i = Math.Max(0, size - n - 3); i <= size - 4; i++) {
                        if (buffer[i] == 13 && buffer[i+1] == 10 &&
                            buffer[i+2] == 13 && buffer[i+3] == 10) {
                            end = i + 4;
                            break;
                        }
                    }
                    if (end < 0) continue;
                    step.Clear().Append("Estado HTTP");
                    string head = System.Text.Encoding.ASCII.GetString(buffer, 0, end);
                    if (!System.Text.RegularExpressions.Regex.IsMatch(head, @"^HTTP/1\.[01] 200[ \r]"))
                        return head;
                    step.Clear().Append("Formato HTTP 200");
                    if (System.Text.RegularExpressions.Regex.IsMatch(head,
                        @"(?im)^(Transfer-Encoding|Content-Encoding):")) break;
                    var lengths = System.Text.RegularExpressions.Regex.Matches(head,
                        @"(?im)^Content-Length:[ \t]*([0-9]+)[ \t]*\r$");
                    int length;
                    if (lengths.Count != 1 || !Int32.TryParse(lengths[0].Groups[1].Value, out length)
                        || length <= 0 || length >= buffer.Length - end) break;
                    expected = end + length;
                    step.Clear().Append("Cuerpo HTTP 200");
                }
                if (size > expected) break;
                if (size == expected)
                    return new System.Text.UTF8Encoding(false, true).GetString(buffer, 0, size);
            }
            throw new System.IO.InvalidDataException();
        }
    }
}
'@
        }
        function Read-ReplayClock {
            [void]$paso.Clear().Append('Instancia')
            $tcp = [Net.Sockets.TcpClient]::new()
            try {
                $juego.Refresh()
                if ($juego.HasExited -ne $false -or $juego.StartTime -ne $inicio) { throw 'Instancia' }
                [void]$paso.Clear().Append('TCP')
                if (!$tcp.ConnectAsync([Net.IPAddress]::Loopback, 2999).Wait(3000)) { throw 'TCP' }
                [void]$paso.Clear().Append('Propietario')
                $puerto = $tcp.Client.LocalEndPoint.Port
                $pares = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 2999 -RemoteAddress '127.0.0.1' -RemotePort $puerto -State Established)
                if ($pares.Count -ne 1 -or $pares[0].OwningProcess -ne $juego.Id) { throw 'Propietario' }
                $raw = [SoloQReplayClockV2]::Read($tcp, $der, $juego, $inicio.ToFileTimeUtc(), $paso)
                [void]$paso.Clear().Append('Instancia final')
                $juego.Refresh()
                if ($juego.HasExited -ne $false -or $juego.StartTime -ne $inicio) { throw 'Instancia' }
                [void]$paso.Clear().Append('Respuesta')
                return Convert-ReplayClock $raw
            } finally { $tcp.Dispose() }
        }
        function Convert-ReplayClock([string]$raw) {
            $parts = $raw -split "\r\n\r\n", 2
            if ($parts.Count -ne 2 -or $parts[0] -notmatch '^HTTP/1\.[01] ([0-9]{3})[ \r]') { throw 'HTTP' }
            $status = [int]$Matches[1]
            if ($status -ne 200) { return [pscustomobject]@{ HTTP = $status } }
            if ($parts[0] -match '(?im)^(Transfer-Encoding|Content-Encoding):') { throw 'Formato' }
            $lengths = @($parts[0] -split "\r\n" | Where-Object { $_ -match '^Content-Length:' })
            if ($lengths.Count -ne 1 -or $lengths[0] -notmatch '^Content-Length:\s*(\d+)\s*$' -or
                [int]$Matches[1] -ne [Text.Encoding]::UTF8.GetByteCount($parts[1])) { throw 'Longitud' }
            [void]$paso.Clear().Append('JSON HTTP 200')
            $data = ConvertFrom-Json -InputObject $parts[1]
            [void]$paso.Clear().Append('Objeto HTTP 200')
            if ($parts[1].TrimStart()[0] -ne '{') { throw 'Formato' }
            [void]$paso.Clear().Append('paused HTTP 200')
            if ($data.paused -isnot [bool]) { throw 'Formato' }
            foreach ($campo in 'time','speed') {
                $value = $data.$campo
                [void]$paso.Clear().Append($campo)
                if ($null -eq $value) {
                    [void]$paso.Append(' ausente o nulo')
                    throw 'Numero'
                }
                if ($value -isnot [int] -and $value -isnot [long] -and
                    $value -isnot [decimal] -and $value -isnot [double]) {
                    [void]$paso.Append(' tipo incompatible')
                    throw 'Numero'
                }
                [void]$paso.Append(' fuera de rango')
                $number = [double]$value
                $maximo = if ($campo -eq 'time') { 86400 } else { 100 }
                if ([double]::IsNaN($number) -or [double]::IsInfinity($number) -or
                    $number -lt 0 -or $number -gt $maximo) { throw 'Rango' }
            }
            [void]$paso.Clear().Append('Reloj validado')
            return [pscustomobject]@{ HTTP = 200; Pausa = $data.paused; Segundo = [double]$data.time }
        }
        $etapa = 'Primera lectura'
        $a = Read-ReplayClock
        if ($a.HTTP -ne 200) { $a; return }
        if (!$a.Pausa) { 'Primera lectura sin pausa'; return }
        $etapa = 'Segunda lectura'
        if ((Read-Host 'Retrocede 30 segundos o mas en la misma repeticion, pausa y escribe LISTO') -cne 'LISTO') { return }
        $b = Read-ReplayClock
        if ($b.HTTP -ne 200) { $b; return }
        [pscustomobject]@{
            HTTP = 200
            AmbasEnPausa = $a.Pausa -and $b.Pausa
            Retroceso30s = ($a.Segundo - $b.Segundo) -ge 30
            InstanciaEstable = $true
        }
    } catch {
        $x = $_.Exception
        while ($x -and $x -isnot [Net.Sockets.SocketException]) { $x = $x.InnerException }
        $codigo = if ($x) { [int]$x.NativeErrorCode } else { 'Sin codigo' }
        [pscustomobject]@{ Etapa = $etapa; Paso = $paso.ToString(); Socket = $codigo }
    }
}
```

Dos lecturas en pausa con retroceso de al menos 30 segundos sirven para contrastar el reloj con la maniobra manual. No demuestran por sí solas el modo, la identidad de la partida ni la exclusión de una sesión de espectador. Un error puede deberse a la configuración, a la conexión o a un formato no admitido. No deducir una causa concreta a partir del código HTTP. El acceso del producto sigue bloqueado hasta disponer de una comprobación independiente de modo y compatibilidad.

Ensayo sintético en Linux x64 y PowerShell 7.4.19. Un servidor TLS local recibió el GET previsto y devolvió una pausa en 754,5 s. Con raíz o IP discordantes no recibió bytes de aplicación. Se comprobaron cero, datos ausentes o inválidos, HTTP 404 y la diferencia entre un retroceso de 29,2 y uno de 30 segundos. No se ejecutó el bloque en Windows durante estas pruebas.

### Diagnóstico de la primera lectura

Con el protocolo de `8e9580a`, el responsable confirmó el ensayo mediante REPLAY. La primera lectura terminó sin resultado. En la línea 91, correspondiente a la llamada de red, se observó la cadena `MethodInvocationException > IOException > SocketException`. El código nativo comunicado fue `10060` (`TimedOut`). No se obtuvo un estado HTTP ni se llegó al segundo punto. Esta observación por sí sola no distingue un fallo de TLS, un error de escritura o una interrupción de lectura. Tampoco acredita que la API estuviera desactivada.

En Linux x64 con PowerShell 7.4.19 se reprodujo una excepción de E/S en el bloque original cuando un servidor TLS sintético entregó HTTP 200 con el cuerpo completo y mantuvo la conexión abierta cinco segundos. Es una causa posible. La versión revisada utiliza HTTP/1.1, procesa el estado al recibir las cabeceras y, para HTTP 200, termina al recibir la longitud declarada sin esperar al cierre. El límite de cinco segundos se aplica a la recepción de la respuesta, con un máximo de cuatro segundos por lectura. No se repite el GET ante un error.

Paso identifica la última operación intentada. Cabeceras indica que aún no se recibió una cabecera completa. Cuerpo HTTP 200 indica que faltaba completar o validar el cuerpo. Formato HTTP 200 indica que la respuesta no cumple los límites del ensayo. Socket solo informa del código nativo si existe una excepción de socket. Sin código es un valor desconocido. No compartir el mensaje de excepción, la pila ni el contenido de la respuesta.

Se probaron once escenarios sintéticos con el bloque revisado. Se aceptaron una respuesta completa sin cierre inmediato y una fragmentada. Se obtuvo 404 sin esperar su cuerpo. Se rechazaron cuerpo incompleto, longitud ausente, codificación por fragmentos, tamaño excesivo, respuesta vacía, entrega tardía, raíz distinta e IP discordante. Las dos últimas no recibieron datos HTTP. La repetición de la primera lectura en Windows se recoge a continuación.

### Primera respuesta HTTP en Windows

El 21 de diciembre de 2026 el responsable comunicó HTTP 404 al repetir la primera lectura de `GET /replay/playback` con el protocolo de `792b664`. La prueba solicitada mantenía `EnableReplayApi=0`, valor observado previamente. El bloque no lee game.cfg, así que el valor efectivo en esa ejecución no se verificó de nuevo. El SHA corresponde al diagnóstico de PowerShell.

Se obtuvo un estado HTTP tras verificar el propietario de la conexión y TLS. El bloque terminó antes de solicitar el retroceso. No se obtuvo reloj, pausa ni segunda lectura. El 404 es compatible con una ruta no disponible y no permite atribuir la causa a la configuración. Tampoco demuestra que la espera anterior se debiera al cierre de la conexión.

### Comparar la opción de reproducción

La comparación del 21 de diciembre buscaba contrastar la lectura de playback con la opción inicialmente desactivada y después activada. Se retiran los pasos de edición manual. Para repetir el ensayo de configuración se utiliza la [preparación automática](#preparación-automática-en-el-candidato).

### Respuesta HTTP 200 y decimales en Windows PowerShell 5

El 21 de diciembre de 2026 el responsable comunicó una segunda ejecución del protocolo de `792b664`. Se obtuvo HTTP 200 en la primera lectura. El JSON superó la conversión y la validación de la pausa. El bloque se detuvo con marca Numero en la línea 148. El ejemplo sintético siguiente devolvió `System.Decimal` en ese equipo.

```powershell
(ConvertFrom-Json '{"time":180.5}').time.GetType().FullName
```

El lector anterior rechazaba ese tipo. La prueba confirma una incompatibilidad del diagnóstico con el [deserializador de .NET Framework](https://github.com/microsoft/referencesource/blob/main/System.Web.Extensions/Script/Serialization/JavaScriptObjectDeserializer.cs). No identifica cuál de los dos campos provocó el rechazo ni permite suponer que ambos estaban presentes. El valor previsto para esta comparación era 1. No se ha confirmado el valor efectivo de game.cfg durante la lectura. No se obtuvo un reloj válido ni se solicitó el retroceso.

El bloque revisado acepta también Decimal, aplica los límites tras convertir el número y conserva el rechazo de cadenas, booleanos y datos ausentes. Si falla el procesamiento identifica el campo y la categoría del error sin mostrar su contenido. En Linux x64 con PowerShell 7.4.19 se inyectaron tipos numéricos sintéticos, incluidos decimales en los dos campos y cero, se rechazaron valores inválidos en ambos y se repitieron los once escenarios TLS y HTTP. El ensayo posterior utilizó el bloque corregido.

### Lectura de pausa y retroceso verificada en Windows

El 21 de diciembre de 2026 el responsable comunicó la salida del bloque corregido en Windows PowerShell 5. El protocolo publicado en `b16517974d79142a2763ff3a6eea78e23241cf4e` quedó integrado en `f9a577e7ff71f85efcc5b3d2e9f7aab92c861692` mediante la [PR #90](https://github.com/Goumes/riot_soloq_analyzer/pull/90).

| HTTP | AmbasEnPausa | Retroceso30s | InstanciaEstable |
| --- | --- | --- | --- |
| 200 | True | True | True |

El bloque realizó dos GET de `/replay/playback` y validó propietario del socket, certificado e instancia para cada lectura. Ambas devolvieron un reloj válido en pausa. Tras el salto manual en el reproductor oficial, el segundo tiempo era al menos 30 segundos menor que el primero. La salida no incluye los tiempos exactos. El ensayo no envió POST ni solicitó capturas o inferencias. Se indicó usar `EnableReplayApi=1`. El bloque no midió la configuración efectiva ni la versión del cliente.

El resultado acredita el reloj en esta repetición. No establece que solo una repetición descargada pueda producirlo. Tampoco acredita la partida vinculada, el control desde SoloQ Lab ni el comportamiento al volver a la aplicación. Mantener el acceso desactivado. No repetir este diagnóstico para intentar identificar el modo.

Para retomar 2.1 hace falta una señal independiente que permita distinguir una repetición descargada de una partida en curso y de una sesión de espectador antes de enviar HTTP desde el producto. Verificarla para la versión del cliente y la misma instancia en una cuenta estándar. Si requiere otra API, revisar primero el diseño y la ficha de Riot. En 2.2 quedan los controles desde la aplicación y la medición del regreso con la actualización activa.

## Indicios de arranque con el juego cerrado

Con la repetición descargada ya cerrada, usa una cuenta estándar de Windows. No hace falta jugar ni observar otra partida. El [diagnóstico](../../../desktop/check-replay-mode.ps1) lee en memoria hasta 64 KiB de cada uno de los tres registros de juego más recientes en Logs/GameLogs. No consulta procesos protegidos para leer argumentos, no abre conexiones ni cambia la configuración. Los registros pueden contener datos privados. No los envíes ni copies su texto.

Desde la raíz del repositorio en PowerShell ejecuta lo siguiente.

```powershell
.\desktop\check-replay-mode.ps1 | Format-Table -AutoSize
```

Si descargaste solo el script, abre PowerShell en su carpeta y ejecuta lo siguiente. Ajusta la ruta de instalación si hace falta.

```powershell
.\check-replay-mode.ps1 -Install 'C:\Riot Games\League of Legends' | Format-Table -AutoSize
```

Comunica únicamente la tabla y, si lo sabes, qué tipo de sesión cerraste en cada posición. Orden 1 es la más reciente por nombre de carpeta. InicioUnico indica si apareció exactamente una línea de inicio reconocible. ArchivoRofl, Espectador y Conexion son hipótesis según extensión, palabra de arranque o dirección IPv4 y puerto. Las menciones sueltas pueden corresponder a recursos compartidos. Conflicto, Desconocido o Sin resultado mantienen la incertidumbre.

Comparar con sesiones conocidas y ya terminadas de la misma versión. Descartar el criterio si falta el marcador, se confunden modos o las señales discrepan. Incluso si discrimina los casos, antes de integrar hace falta demostrar procedencia y asociación a la instancia que posee el socket, descartar sustitución y registros antiguos, verificar versión y contrastar la partida. Una coincidencia de hora es insuficiente. No habilitar controles a partir de archivos editables ni incorporar otra API sin revisar el diseño y la ficha de Riot.

## Comprobación desde la ficha del candidato

Solo para el clon Windows x64 con la web compilada. Cierra SoloQ y vuelve a abrir `.\.tools\SoloQ.cmd` sin elevar permisos. Abre manualmente una repetición descargada en League, entra en Vídeo en la partida terminada del perfil activo y pulsa **Comprobar conexión con League**. Comparte únicamente la frase bajo el botón. No hace falta enviar capturas ni datos de la partida.

Cada pulsación inicia como máximo una ejecución de Windows PowerShell, sin perfil y con límite de 15 segundos. Usa el [protocolo TLS](#comprobar-tls-sin-consultar-la-reproducción) con la misma raíz pública incorporada al script y comprobada por SHA-256. No descarga ni instala la raíz. Windows podría consultar emisores durante la validación. Comprueba la instancia y el propietario del extremo servidor mediante la pareja de puertos antes y después de autenticar TLS. No utiliza HTTP con el juego. La prueba no cambia la configuración ni inicia el Coach.

- Si no identifica una única instancia, comprueba que la repetición está abierta en el juego. El lobby por sí solo no basta.
- El fallo de puerto, propietario o certificado indica la fase que no pudo verificarse. No demuestra que la API esté deshabilitada.
- Si no termina la comprobación, conserva la política de ejecución de Windows. Es posible que haya vencido el plazo o que PowerShell no haya podido ejecutar el script.
- TLS verificado solo acredita esa conexión. No identifica la versión, el modo, el ejecutable firmado ni la partida. El control sigue desactivado y el marcado manual sigue disponible.

Para los [indicios de arranque](#indicios-de-arranque-con-el-juego-cerrado) cierra el juego. Si falla la carpeta predeterminada usa la raíz que contiene Game y Config sin compartirla. El script indica en qué etapa se detuvo y descarta las filas parciales.

```powershell
.\desktop\check-replay-mode.ps1 -Install (Read-Host 'Carpeta de League of Legends') | Format-Table -AutoSize
```
