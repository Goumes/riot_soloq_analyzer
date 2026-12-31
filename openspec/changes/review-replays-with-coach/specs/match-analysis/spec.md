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

#### Scenario: Acompañar la repetición sin acceso al reproductor

- **WHEN** el jugador indica que está viendo una repetición sin control disponible y abre una jugada
- **THEN** la revisión muestra el instante de decisión y desde dónde empezar a mirar hasta diez segundos antes, sin avanzar el reloj ni contactar con el juego
- **AND** se suspende la actualización al volver mientras dure esa revisión y se conserva la pregunta de la jugada

#### Scenario: Volver a ver la preparación

- **WHEN** el jugador pide ver la preparación de una jugada con una repetición vinculada
- **THEN** se salta diez segundos antes del punto, con mínimo de 0:00, sin mover el punto de conversación
