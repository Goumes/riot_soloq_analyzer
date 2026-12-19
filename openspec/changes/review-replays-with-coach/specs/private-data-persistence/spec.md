## ADDED Requirements

### Requirement: Memoria de revisión por partida e instante

La aplicación SHALL conservar por perfil el punto de juego, la conversación, preguntas y respuestas, conclusiones disponibles, procedencia y vínculos opcionales a evento y ejercicio. Las capturas temporales SHALL quedar fuera de registros, historial y copias de SoloQ Lab. El historial SHALL identificar qué turnos utilizaron imágenes sin sugerir que siguen disponibles.

#### Scenario: Restaurar sin la repetición

- **WHEN** se recupera una copia del perfil y ya no está disponible la repetición original
- **THEN** se pueden leer por instante las conversaciones y conclusiones con sus referencias y límites, sin imágenes ni acceso a puntos de otro perfil con identificadores iguales

#### Scenario: Cerrar o cambiar de perfil con una captura pendiente

- **WHEN** se cierra la revisión, cambia el perfil, se cancela la preparación o termina el envío
- **THEN** se eliminan los adjuntos temporales de la aplicación y las respuestas tardías solo se vinculan al turno y perfil originales
