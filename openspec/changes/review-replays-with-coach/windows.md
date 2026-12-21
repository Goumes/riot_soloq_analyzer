# Verificación de la repetición oficial

## Situación de la integración

El 21 de diciembre de 2026 se revisaron las [políticas generales de Riot](https://developer.riotgames.com/policies/general), las [políticas de League of Legends](https://developer.riotgames.com/docs/lol#game-policy) y la [Replay API](https://developer.riotgames.com/docs/lol#replay-api). Riot pide registrar el producto y auditar los cambios en el Developer Portal. La descripción facilitada cubre la consulta de Match-V5 después del cierre del proceso. Falta acreditar la revisión del control de repeticiones y de las imágenes opcionales. No se ha modificado la ficha del producto.

Texto propuesto para sustituir la descripción, sujeto a revisión del responsable antes de enviarlo al portal.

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
