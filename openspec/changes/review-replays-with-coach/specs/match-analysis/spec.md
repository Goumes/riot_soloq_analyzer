## ADDED Requirements

### Requirement: Revisión sincronizada de una repetición oficial

El jugador SHALL poder abrir desde su perfil una repetición oficial en Windows de una partida terminada, consultar el tiempo de juego, pausar, reanudar, saltar a un punto sugerido y marcar cualquier instante válido en segundos. Navegar por la repetición SHALL funcionar sin capturas ni turnos de inferencia.

#### Scenario: Capturar con SoloQ a pantalla completa

- **WHEN** el jugador solicita una captura con la ventana de la repetición vinculada detrás de SoloQ o minimizada
- **THEN** el host SHALL obtener un fotograma nuevo de esa ventana sin capturar el escritorio ni activar League
- **AND** si estaba minimizada SHALL restaurarla temporalmente sin activarla y volver a minimizar la misma ventana tras el intento, incluso al fallar o cancelar, salvo intervención del usuario o pérdida de identidad
- **AND** si no puede confirmar ventana, reloj o restitución SHALL descartar la captura y conservar la consulta por texto

#### Scenario: Elegir instantes en la repetición vinculada

- **WHEN** durante los ensayos del candidato el jugador captura manualmente distintos instantes pausados
- **THEN** la revisión SHALL conservar hasta tres miniaturas con su segundo de juego, impedir duplicados y una cuarta captura antes de solicitarla y permitir retirar una o descartar toda la selección
- **AND** SHALL indicar su carácter local y el posible consumo de un envío, sin consultar al Coach, y descartar resultados tardíos tras cancelar o cambiar de conversación

#### Scenario: Probar una miniatura local en pausa

- **WHEN** durante los ensayos del candidato el jugador pide una vista previa de la repetición vinculada y pausada
- **THEN** el host SHALL limitarla a la única ventana verificada y al mismo reloj antes y después, sin cambiar la reproducción ni consultar al Coach
- **AND** SHALL descartar resultados dudosos y permitir borrar la miniatura sin conservarla en el historial
- **AND** el jugador SHALL poder ver cada captura completa con detalle original hasta 1920 × 1080 en un visor que ocupe la ventana, conserve las proporciones al redimensionar y devuelva el foco a la miniatura con Escape o Cerrar, sin solicitar otra captura ni iniciar una consulta

#### Scenario: Comprobar la ventana sin obtener imágenes

- **WHEN** durante los ensayos del candidato el jugador pide comprobar la ventana tras confirmar el vínculo
- **THEN** el candidato SHALL contrastar la instancia y el modo antes y después y distinguir una única ventana estable de la ausencia, ambigüedad o incertidumbre sin revelar identificadores
- **AND** la comprobación SHALL evitar capturas, cambios de reproducción e inferencias y su resultado no autoriza operaciones posteriores

#### Scenario: Solicitar control tras una apertura confirmada

- **WHEN** durante los ensayos la ficha de Windows conserva la apertura confirmada del perfil y el jugador solicita vincular el reproductor
- **THEN** el host SHALL verificar en cada operación la misma instancia, versión, modo y propiedad de la conexión utilizada, con comprobación previa al envío y tras la respuesta
- **AND** si falta el identificador de partida, tras una lectura inicial SHALL esperar confirmación explícita de correspondencia antes de sondear el reloj o aceptar cambios
- **AND** cerrar, cambiar de perfil, perder la instancia o terminar la preparación SHALL cancelar las operaciones y liberar el vínculo sin activar capturas

#### Scenario: No se logra el primer vínculo

- **WHEN** la apertura se confirmó pero falla una comprobación al vincular
- **THEN** la ficha SHALL indicar la etapa mediante un mensaje predefinido y conservar la revisión manual sin revelar la respuesta de League, los errores internos ni datos de la instalación
- **AND** el host SHALL liberar los recursos de verificación sin reintentar órdenes

#### Scenario: La escucha pertenece a otro proceso

- **WHEN** al solicitar el vínculo Windows devuelve una única escucha con propietario positivo distinto del juego estable
- **THEN** la ficha SHALL distinguir la discrepancia de una consulta inconclusa y ofrecer revisión manual sin identificar al propietario
- **AND** el host SHALL interrumpir el vínculo antes de abrir una conexión al reproductor o solicitar confirmación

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

#### Scenario: Contrastar el modo sin controlar el juego

- **WHEN** el jugador inicia el ensayo externo ante una repetición descargada o como espectador
- **THEN** el ensayo SHALL limitar las lecturas del cliente a la fase y configuración de repeticiones, contrastar la estabilidad de la instancia local y mostrar solo un resumen sin identificadores
- **AND** una muestra inestable SHALL descartarse sin conectar al juego, guardar datos ni habilitar control o capturas

#### Scenario: Cerrar la repetición con actualización al volver activa

- **WHEN** se cierra una repetición vinculada y se vuelve a SoloQ Lab tras un minuto con la actualización al volver activada
- **THEN** se desvincula la sesión y ese cierre no inicia consultas a Riot ni turnos del Coach

#### Scenario: Comprobar la conexión antes del vínculo

- **WHEN** durante los ensayos del candidato el jugador solicita el diagnóstico del candidato desde una partida terminada de su perfil activo
- **THEN** el host limita la prueba a la conexión local y TLS, sin HTTP al juego, y muestra solo un estado sin datos privados
- **AND** incluso con TLS válido conserva el marcado manual sin habilitar control, captura ni inferencia

#### Scenario: Comprobar la escucha antes de abrir una repetición

- **WHEN** durante los ensayos del candidato el jugador pide el diagnóstico desde una partida terminada sin juego abierto ni referencia de apertura
- **THEN** la ficha SHALL distinguir una escucha local presente, una consulta sin filas y una comprobación inconclusa sin identificar aplicaciones ni asegurar que el puerto quede libre
- **AND** la comprobación SHALL ser pasiva y no iniciar la preparación, la descarga ni una conexión al juego

#### Scenario: Evitar una conexión de diagnóstico a un proceso ajeno

- **WHEN** durante los ensayos del candidato el jugador solicita el diagnóstico con el juego abierto y Windows no confirma que la escucha local corresponde al juego
- **THEN** el host SHALL terminar antes de abrir TCP al juego e informar de la discrepancia solo cuando exista evidencia positiva
- **AND** una escucha del juego en otra dirección SHALL ser solo un indicio sin habilitar un destino alternativo ni el control

#### Scenario: Falta la escucha con el juego abierto

- **WHEN** durante los ensayos del candidato la consulta de la escucha del reproductor termina sin filas con la misma instancia del juego abierta
- **THEN** el diagnóstico SHALL distinguir la ausencia observada del fallo al abrir TCP, de la consulta inconclusa y de un propietario ajeno
- **AND** SHALL conservar la revisión manual sin atribuir la ausencia a una aplicación concreta ni intentar destinos alternativos

#### Scenario: Comprobar la apertura desde la misma ficha

- **WHEN** durante los ensayos del candidato el jugador comprueba la conexión tras abrir una repetición desde SoloQ Lab
- **THEN** el host SHALL contrastar el cliente y el modo antes y después de TLS, la relación temporal y de proceso con la apertura, el propietario de la conexión y la versión, sin enviar HTTP al juego
- **AND** SHALL descartar la referencia al terminar o cambiar de perfil y no atribuir un resultado a otra partida ni habilitar controles con el diagnóstico

#### Scenario: Preparar y restituir Replay API sin editar archivos a mano

- **WHEN** el jugador inicia la revisión oficial de una partida terminada en el candidato
- **THEN** SoloQ SHALL preparar automáticamente el ajuste antes de abrir la repetición y conservar intacta una activación previa
- **AND** al terminar, salir o cambiar de perfil SHALL restituir su propio cambio, con recuperación tras interrupción y sin reemplazar otros ajustes
- **AND** ante instalación ambigua, archivo ocupado o juego abierto SHALL conservar la revisión manual y explicar el impedimento sin elevar permisos ni habilitar el control

#### Scenario: Abrir o descargar desde una partida terminada

- **WHEN** el jugador pide abrir la repetición de su perfil en el candidato con el cliente correcto disponible
- **THEN** SoloQ SHALL pedir a League una sola descarga si hace falta, esperar a que esté disponible y preparar la API justo antes de solicitar la apertura
- **AND** SHALL conservar el ajuste previo, restaurar su propio cambio al terminar y mantener separado el control del reproductor

#### Scenario: Repetición inaccesible o sesión cancelada

- **WHEN** el cliente indica caducidad o incompatibilidad, no se puede confirmar la disponibilidad, cambia la cuenta o el jugador sale de la revisión
- **THEN** SoloQ SHALL distinguir la indisponibilidad confirmada de la incertidumbre, impedir nuevas órdenes de apertura y conservar la revisión por texto
- **AND** SHALL cancelar esperas y recuperar el ajuste propio ante fallo o salida, sin exponer datos del cliente

#### Scenario: Contrastar la apertura con el cliente

- **WHEN** League acepta la petición de abrir la repetición
- **THEN** SoloQ SHALL distinguir la aceptación de una indicación de reproducción sin partida activa y con versión estable en el mismo cliente
- **AND** ante datos ausentes o contradictorios SHALL conservar la incertidumbre sin repetir la apertura ni conceder control

### Requirement: Interfaz de revisión lista para el jugador

Una vez terminadas las pruebas de control y antes de dar por completado el cambio, la revisión SHALL ofrecer un recorrido simple, útil y práctico sin botones ni textos de prueba.

#### Scenario: Abrir y controlar en una acción

- **WHEN** el jugador pulsa Abrir repetición con el cliente disponible y la grabación local o descargable
- **THEN** SoloQ SHALL descargarla solo si hace falta, preparar Replay API en segundo plano y abrirla sin pedir otra acción
- **AND** al verificar partida, perfil, instancia, modo y conexión SHALL vincular automáticamente y ofrecer reloj, pausa, reanudación, salto y marcado sin confirmación adicional
- **AND** si la sesión es ambigua SHALL impedir control y captura y conservar la revisión manual

#### Scenario: Cerrar el reproductor sin volver a la ficha

- **WHEN** el jugador cierra la repetición con SoloQ en primer o segundo plano
- **THEN** SoloQ SHALL detener el reloj, cancelar operaciones, liberar el vínculo y sus recursos y restituir su propio ajuste sin intervención del jugador
- **AND** SHALL permitir una nueva apertura sin conservar el vínculo anterior ni iniciar sincronizaciones o consultas al Coach

#### Scenario: Revisar una jugada en la interfaz final

- **WHEN** el jugador abre una revisión guiada o libre, controla la repetición, marca una jugada y consulta al Coach
- **THEN** la ficha SHALL mostrar solo acciones pertinentes y mensajes comprensibles en cada estado, sin diagnósticos de conexión, ventana o captura, instrucciones de ensayo ni resultados técnicos visibles o accesibles por teclado
- **AND** SHALL conservar las comprobaciones de seguridad y el consentimiento para enviar imágenes

#### Scenario: Continuar cuando el reproductor deja de responder

- **WHEN** la repetición no está disponible o se pierde el vínculo
- **THEN** la ficha SHALL explicar el siguiente paso en lenguaje cotidiano y permitir la revisión manual sin perder el borrador ni exigir pruebas técnicas
