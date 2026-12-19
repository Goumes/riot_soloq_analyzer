# Ingesta y normalización de Riot

## Purpose

Obtener partidas recientes de Solo/Duo, cronologías pertinentes para el rol de entrenamiento y observaciones de rango. Conservar la procedencia y la disponibilidad de los datos durante cada actualización.

## Requirements

### Requirement: Peticiones autorizadas y encaminadas a Riot

El servidor SHALL resolver la cuenta mediante Riot ID y plataforma, consultar historial y cronologías mediante la ruta regional, y consultar rango mediante la ruta de plataforma. SHALL enviar la clave de Riot únicamente desde el servidor y respetar `Retry-After` mediante una pausa compartida por las operaciones que usan la clave.

#### Scenario: Consulta de datos regionales y de plataforma

- **WHEN** se actualizan las partidas y el rango de un perfil vinculado
- **THEN** las peticiones de partidas usan la ruta regional de Match-V5 y la de rango usa la plataforma de League-V4, con la clave en la petición saliente del servidor

#### Scenario: Riot solicita una pausa

- **WHEN** Riot devuelve un 429 con una espera válida
- **THEN** la actualización conserva el punto de reanudación, comunica la espera y evita nuevas consultas antes de su vencimiento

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

### Requirement: Correspondencia entre la partida y la evidencia

El normalizador SHALL validar el identificador de la partida, la plataforma y el participante del perfil antes de aceptar los datos. SHALL asociar la cronología con esa misma partida, deduplicar eventos repetidos y conservar como ausentes los datos que la evidencia disponible no permite calcular.

#### Scenario: Riot devuelve una identidad que no corresponde

- **WHEN** el detalle o la cronología devuelve un identificador distinto del solicitado, o los participantes del detalle no identifican unívocamente al jugador
- **THEN** el dato discrepante se rechaza y no se vincula a la partida solicitada

#### Scenario: Partida disponible sin cronología

- **WHEN** el detalle identifica al jugador pero no hay cronología disponible
- **THEN** se conserva el marcador y la cronología permanece ausente, con los indicadores derivados correspondientes sin valor

#### Scenario: Reconciliación de eventos incompleta

- **WHEN** una cronología no cubre el intervalo necesario o sus eventos no concuerdan con el marcador
- **THEN** los indicadores que dependen de esa evidencia se consideran no disponibles

### Requirement: Cambio de identificador al rotar la clave

La integración SHALL comprobar el participante de una partida histórica antes de sustituir un PUUID que haya cambiado al rotar la clave. Cuando la comprobación sea satisfactoria, SHALL conservar la relación con los identificadores anteriores y el historial de entrenamiento.

#### Scenario: Prueba histórica insuficiente

- **WHEN** el nombre visible se resuelve en un PUUID distinto pero no hay una partida que permita confirmar al participante histórico
- **THEN** la aplicación conserva el perfil y comunica que no puede verificar el cambio

### Requirement: Reanudación con progreso y procedencia coherentes

La actualización SHALL identificar el progreso confirmado y la cobertura de los resultados guardados, permitiendo reintentar operaciones incompletas sin duplicar partidas ni degradar evidencia válida.

#### Scenario: Interrupción después de persistir un resultado

- **WHEN** una actualización que ya guardó una partida se interrumpe antes de procesar la siguiente y vuelve a ejecutarse
- **THEN** la partida guardada se recupera una sola vez, su procedencia sigue accesible y la actualización retoma el trabajo incompleto

### Requirement: Consistencia entre actualización e importación

El sistema SHALL mantener un estado coherente cuando una actualización de Riot y una importación actúen sobre el mismo perfil, conservando las relaciones y la evidencia válida ya publicadas.

#### Scenario: Escrituras simultáneas sobre una partida

- **WHEN** una importación y una actualización intentan publicar versiones de una misma partida en el mismo perfil
- **THEN** el resultado final corresponde a una publicación válida, conserva las relaciones y evidencia válida y comunica a cada operación su resultado confirmado o recuperable

### Requirement: Versiones de fuentes y resultados analíticos derivados

El resultado derivado SHALL poder identificar fuente, versión de normalización y definición de métrica, o declarar procedencia desconocida para datos anteriores. El sistema SHALL diferenciar resultados actuales y obsoletos y emitir recuentos de fallos, reintentos y cobertura sin identificadores personales.

#### Scenario: Corrección parcial de la fuente

- **WHEN** cambia una cronología y se mantiene el marcador
- **THEN** solo los derivados afectados dejan de ser elegibles como vigentes, el marcador y evidencia histórica se conservan y el resultado nuevo registra su procedencia

### Requirement: Custodia central de credenciales para el grupo

El servicio de sincronización SHALL obtener la clave de Riot desde un gestor de secretos configurado por el responsable y enviarla únicamente a los endpoints de Riot autorizados. La clave SHALL quedar fuera de Git y su historial, logs, artefactos de CI, instaladores, respuestas a usuarios y copias. El responsable SHALL poder rotarla sin sustituir el instalador.

#### Scenario: Rotar la clave del servicio

- **WHEN** se sustituye la clave en el gestor de secretos del backend
- **THEN** las siguientes consultas autorizadas se autentican con el nuevo valor y las instalaciones existentes mantienen su capacidad de sincronizar
- **AND** ninguna respuesta ni registro contiene el valor nuevo o el anterior

### Requirement: Autorización del servicio de sincronización

El servicio SHALL comprobar identidad de instalación, permiso vigente y autorización de la cuenta del perfil antes de consultar Riot. SHALL exigir una relación acreditada entre cada partida solicitada y el historial de una cuenta autorizada para esa instalación antes de consultar su detalle o cronología. SHALL aceptar únicamente las operaciones de ingesta autorizadas y encaminar las plataformas y regiones con su propio catálogo.

#### Scenario: Solicitud sin permiso o fuera del contrato

- **WHEN** la credencial de instalación falta, no es válida o corresponde a una membresía revocada, o cuando una solicitud incluye una operación, plataforma o destino ajenos al contrato
- **THEN** el servicio rechaza la consulta sin enviar tráfico a Riot ni revelar información de otro miembro

#### Scenario: Miembro solicita un recurso de otro perfil

- **WHEN** una instalación autorizada solicita rango o historial de una cuenta que el responsable autorizó únicamente para otro miembro, o pide el detalle o la cronología de una partida sin relación acreditada con una de sus cuentas autorizadas
- **THEN** el servicio rechaza la consulta sin enviar tráfico a Riot ni revelar información del otro perfil

### Requirement: Cuotas del servicio de sincronización

El servicio SHALL limitar el consumo por instalación y coordinar las cuotas y las pausas de la clave entre los miembros que la usan.

#### Scenario: Agotar la cuota durante sincronizaciones concurrentes

- **WHEN** el límite de una ventana compartida se alcanza o Riot solicita una pausa para una ruta
- **THEN** el servicio impide las nuevas consultas afectadas hasta el vencimiento correspondiente y comunica la espera
- **AND** la instalación conserva el punto de reanudación previamente confirmado
