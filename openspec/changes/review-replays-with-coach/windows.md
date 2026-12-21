# Verificación de la repetición oficial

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
3. Un valor ausente o 0 indica que falta la opción explícita. Si procede después de la revisión de Riot, con el juego cerrado conserva una copia local de game.cfg y añade `EnableReplayApi=1` dentro de la sección `[General]`. Vuelve a abrir la repetición. Para revertir, restaura el valor previo. La presencia de un puerto abierto no acredita una repetición.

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
