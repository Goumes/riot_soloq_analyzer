## ADDED Requirements

### Requirement: Revisión sincronizada de una repetición oficial

El jugador SHALL poder asociar explícitamente una repetición oficial abierta en Windows a una partida terminada de su perfil, consultar el tiempo de juego, pausar, reanudar, saltar a un punto sugerido y marcar cualquier instante válido en segundos. Navegar por la repetición SHALL funcionar sin capturas ni turnos de inferencia.

#### Scenario: Seleccionar y fijar un punto

- **WHEN** el jugador salta a una jugada sugerida o elige manualmente el instante 12:34
- **THEN** la revisión identifica partida y segundo 754, admite que no haya evento asociado y mantiene ese punto en la pregunta aunque avance el reloj

#### Scenario: Repetición no vinculada o cliente incompatible

- **WHEN** falta la conexión, hay una discrepancia de partida o la sesión corresponde a juego en curso
- **THEN** se desactivan control y captura, se explica la limitación y se conserva la consulta manual del historial de partidas terminadas

#### Scenario: Distinguir automáticamente el modo antes de transmitir

- **WHEN** la sesión es en vivo, de espectador, ambigua o cambia durante la conexión
- **THEN** el host bloquea el envío a playback y la captura, invalida el vínculo y conserva la revisión manual
- **AND** la confirmación de partida nunca sustituye la verificación automática de una repetición descargada

#### Scenario: Cerrar la repetición con actualización al volver activa

- **WHEN** se cierra una repetición vinculada y se vuelve a SoloQ Lab tras un minuto con la actualización al volver activada
- **THEN** se desvincula la sesión y ese cierre no inicia consultas a Riot ni turnos del Coach

#### Scenario: Comprobar la conexión antes del vínculo

- **WHEN** el jugador solicita el diagnóstico del candidato desde una partida terminada de su perfil activo
- **THEN** el host limita la prueba a la conexión local y TLS, sin HTTP al juego, y muestra solo un estado sin datos privados
- **AND** incluso con TLS válido conserva el marcado manual sin habilitar control, captura ni inferencia

#### Scenario: Preparar y restituir Replay API sin editar archivos a mano

- **WHEN** el jugador inicia la revisión oficial de una partida terminada en el candidato
- **THEN** SoloQ SHALL preparar automáticamente el ajuste antes de abrir la repetición y conservar intacta una activación previa
- **AND** al terminar, salir o cambiar de perfil SHALL restituir su propio cambio, con recuperación tras interrupción y sin reemplazar otros ajustes
- **AND** ante instalación ambigua, archivo ocupado o juego abierto SHALL conservar la revisión manual y explicar el impedimento sin elevar permisos ni habilitar el control
