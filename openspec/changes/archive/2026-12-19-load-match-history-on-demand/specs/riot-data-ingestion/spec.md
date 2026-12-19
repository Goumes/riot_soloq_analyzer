## MODIFIED Requirements

### Requirement: Descubrimiento incremental del historial

La aplicación SHALL descubrir partidas de Solo/Dúo por páginas de hasta 50 identificadores, deduplicar por cuenta y partida y distinguir historial conocido, agotamiento, huecos y límite alcanzado. SHALL limitar los detalles y cronologías al lote autorizado por el disparador. SHALL reservar la recuperación de cronologías anteriores para una petición explícita y acotada del jugador.

#### Scenario: Ventana de descubrimiento incompleta

- **WHEN** la exploración alcanza el límite configurado con una página llena sin encontrar partidas conocidas
- **THEN** el resultado indica cobertura parcial y conserva los identificadores descubiertos para la actualización
- **AND** se ofrece continuar bajo demanda sin encadenar la página siguiente

#### Scenario: Recuperación de una cronología

- **WHEN** el jugador pide recuperar cronologías de partidas guardadas del rol entrenado
- **THEN** la partida pertinente puede entrar en un lote de hasta diez reparaciones por petición aunque quede fuera de la última página reciente y se mantiene la evidencia válida ya almacenada

#### Scenario: Cuenta con 600 partidas

- **WHEN** termina el alta de un nuevo perfil mediante Riot con 600 partidas disponibles
- **THEN** se solicita automáticamente una sola página de hasta 50 identificadores recientes y se procesan solo esas partidas, en orden de más reciente a más antigua
- **AND** activar el perfil recién creado no dispara una segunda búsqueda y restaurar una copia no inicia una descarga

#### Scenario: Apertura sin novedades

- **WHEN** se abre una instalación conectada con perfil activo autorizado, historial previo al día y sin pausa de cuota
- **THEN** una sola consulta de identificadores recientes comprueba si hay novedades, sin solicitar detalles, cronologías, rango ni reparaciones si no las hay

#### Scenario: Novedades por encima del límite de apertura

- **WHEN** en la primera página hay 14 partidas posteriores a la última sincronizada
- **THEN** se descargan automáticamente solo las diez más recientes y se ofrecen las cuatro restantes para continuar a petición
- **AND** reabrir sin otras novedades no descarga las cuatro pendientes ni pierde su referencia

#### Scenario: Actualización y ampliación manuales

- **WHEN** el jugador actualiza las novedades, continúa un intervalo pendiente o solicita partidas anteriores
- **THEN** cada acción procesa hasta 50 identificadores de su intervalo, reutiliza lo disponible y mantiene pendientes los huecos fuera del lote incluso si se intercalan nuevas partidas

#### Scenario: Trabajo antiguo pendiente

- **WHEN** se abre un perfil con una descarga anterior interrumpida de cientos de partidas
- **THEN** se conservan el avance confirmado y los intervalos pendientes, se evita la reanudación masiva y cada continuación explícita respeta el límite manual

#### Scenario: Autorización vencida o cuota agotada

- **WHEN** el servicio no puede acreditar una partida en el lote permitido o solicita una pausa
- **THEN** se conserva el avance, se respeta la pausa compartida y se indica cómo reintentar sin explorar páginas ajenas al lote ni omitir la autorización

#### Scenario: Confirmar novedades al volver a SoloQ Lab

- **WHEN** la opción está activa y la ventana vuelve a estar visible y enfocada tras una ausencia de al menos un minuto
- **THEN** el servicio agrupa los eventos de regreso y consulta hasta diez identificadores recientes del perfil autorizado, sin duplicar una actualización concurrente
- **AND** solo guarda partidas nuevas de Solo/Dúo verificadas y las identifica en el historial sin iniciar inferencia

#### Scenario: Resultado retrasado o regreso sin novedades

- **WHEN** el primer intento al volver no encuentra novedades o Riot solicita una pausa
- **THEN** se permite como máximo otra consulta después de al menos 60 segundos y de cualquier pausa de Riot, sin superar diez partidas nuevas en total
- **AND** si siguen sin aparecer novedades no se infiere un resultado, no se modifica el progreso y quedan disponibles las consultas manuales
