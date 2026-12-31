# Design

## Context

La [propuesta](proposal.md) amplía la revisión de una partida terminada. `replay.tsx` ya maneja vídeo local y desfase. Las anotaciones admiten partida, segundo, evento y objetivo. `coach-context.ts` delimita la evidencia alrededor de un instante y `coach-evidence.ts` resuelve sus referencias. El puente actual envía texto. La capacidad de adjuntar imágenes debe comprobarse de extremo a extremo.

## Goals / Non-Goals

**Objetivos.** Poder completar la revisión por texto con independencia del soporte visual. Conservar un único historial consultable por jugada. Separar el coste de navegar del de consultar al Coach.

**Fuera de alcance.** Grabación continua, análisis durante la partida, lanzamiento o descarga sin petición del jugador, cambios de configuración ajenos a Replay API y un segundo sistema de objetivos.

## Decisions

### Un punto estable para cada conversación

Desde la partida o el ejercicio, pedir al Coach sugerencias justificadas por el contexto disponible o marcar directamente un momento. Validar las sugerencias contra la cronología reconciliada y la duración. Si faltan eventos válidos, conservar el marcado manual. Al fijar una jugada, guardar perfil, partida, segundo de juego y conversación. Evento y versión del ejercicio son opcionales. Mantener el borrador en ese punto aunque siga la reproducción. Cambiar de jugada exige una selección explícita.

Reutilizar la anotación y los turnos existentes para abrir el intercambio desde cada referencia. El desfase del vídeo aportado por el usuario se aplica solo al reproducir ese vídeo. Guardar segundos de juego permite volver al punto desde otra fuente. Reutilizar la selección por ejercicio y la confirmación de propuestas de entrenamiento. La revisión de repeticiones añade el vínculo al instante, sin volver a evaluar el cierre de objetivos.

### Repetición oficial en Windows

El jugador solicita la apertura desde SoloQ Lab o abre la repetición en League. El vínculo es una operación independiente. El candidato prepara la [Replay API de Riot](https://developer.riotgames.com/docs/lol#replay-api) a petición del jugador antes de abrir la repetición. Gestiona únicamente `EnableReplayApi` en la sección General de game.cfg. Verificar las [políticas de Riot](https://developer.riotgames.com/policies/general), el estado de revisión del producto y la compatibilidad de la versión antes de habilitar la integración.

El host Tauri limita la conexión a la dirección local de Replay API con certificado validado. Admitir únicamente lectura y control de reproducción mediante GET y POST de `/replay/playback`, con parámetros validados. Consultar el reloj solo durante la revisión activa. El puerto abierto por sí solo resulta insuficiente para acreditar una repetición. Verificar el modo y contrastar la partida si hay identificador. Si falta el identificador, pedir al jugador confirmar la correspondencia y mostrar el origen manual. Bloquear control y captura ante discrepancia, sesión ambigua, juego en curso o pérdida de vínculo. Conservar la revisión manual del historial.

Excluir el regreso asociado al cierre de la repetición vinculada de la comprobación opcional de [sincronización](../archive/2026-12-19-load-match-history-on-demand/design.md). Invalidar la asociación al cerrar o cambiar de perfil. Quedan excluidos el acceso directo a memoria y las acciones en el cliente fuera del flujo de repetición solicitado.

### Contexto y coste por pregunta

Resolver en el servidor las referencias autorizadas del perfil. Incluir la pregunta, el ejercicio pertinente, los mensajes necesarios del punto y las muestras y eventos disponibles en la ventana actual de ±90 segundos. Distinguir cobertura, hechos y declaraciones.

Al preparar el turno solicitado, seleccionar localmente los antecedentes vinculados al problema planteado o al ejercicio. Incluir solo el fragmento pertinente, su estado y la referencia al turno, partida y segundo originales. Si falta una relación justificable, omitirlo. El historial completo sigue disponible para abrirlo a petición. Evitar inferencias adicionales para seleccionar o resumir y el reenvío de imágenes anteriores.

Conservar como hipótesis toda interpretación que el jugador no haya confirmado. Una conclusión confirmada conserva su alcance original. Para modificar el plan, presentar una propuesta nueva y exigir la confirmación de su versión mediante el flujo existente.

Cada solicitud explícita de sugerencias o respuesta abre como máximo un turno. Navegar, marcar, preparar imágenes y reabrir el historial requieren cero turnos. Correlacionar por perfil, conversación y solicitud. Al reconectar consultar el resultado original. Ante un fallo definitivo, permitir formular una nueva pregunta por decisión del jugador.

### Capturas puntuales y opcionales

Empezar cada pregunta solo con texto. Comprobar soporte visual en el modelo y el transporte seleccionados. Si es desconocido, mantener el texto disponible. A petición del jugador, permitir seleccionar hasta tres instantes de la ventana de repetición verificada. El límite inicial permite ver el antes, el momento y el después de una decisión. Medir su coste antes de ampliarlo. La API de reproducción aporta el reloj. La captura de ventana requiere soporte independiente en Windows.

Pausar para los saltos necesarios, comprobar el tiempo obtenido y restaurar posición, velocidad y estado si el vínculo sigue vigente. Descartar capturas dudosas. Mostrar miniaturas, tiempos y aviso de posible consumo adicional. Permitir quitar imágenes, cancelar o confirmar el envío de la selección. Validar formato, dimensiones y peso en host y puente. Nunca capturar el escritorio completo ni aceptar rutas o URL arbitrarias.

Mantener las imágenes en memoria solo durante la preparación y el envío. Liberarlas al descartar, fallar, cancelar, enviar, cerrar o cambiar de perfil. Excluirlas de registros, caché persistente y copias. Informar antes del envío de que el proveedor recibirá las imágenes seleccionadas. La eliminación local solo cubre SoloQ Lab. Registrar en el inventario de fuentes del turno la procedencia visual, partida y tiempos de las capturas enviadas. El visor identifica la evidencia histórica sin ofrecer recuperar la imagen. En réplicas usar contexto textual reconstruido para evitar que un hilo remoto arrastre imágenes anteriores. Mostrar el consumo informado por el proveedor y marcar como desconocido el que falte.

## Risks / Trade-offs

- [Pantalla negra o ventana distinta] → Verificar la fuente antes de cada captura, interrumpir la secuencia y ofrecer continuar por texto.
- [Información visible solo para el espectador] → Pedir la perspectiva del jugador y separar lo visible en la repetición de lo que podía conocer al decidir.
- [Respuesta tardía o referencia corregida] → Validar perfil y turno originales, preservar la versión consultada y señalar fuentes que hayan cambiado.
- [Consumo variable] → Comparar la misma pregunta sintética con cero, una y tres imágenes en el mismo modelo. Registrar solicitudes, bytes y uso disponible. Un contador ausente queda sin estimación.

## Migration Plan

Añadir enlaces opcionales versionados entre anotación y conversación. Leer registros anteriores sin inventar vínculos. Probar restauración de copias completas y segmentadas antes de activar la revisión por texto. Habilitar por separado control y capturas tras verificar Windows. Si falla una integración, desactivarla y conservar las anotaciones, el historial textual y el reproductor existente. Evitar escrituras con versiones que descarten vínculos desconocidos.

### Adelanto de texto en rama independiente

La autorización del responsable permite implementar y probar 1.1–1.3 en `feature/review-replays-text`. La integración en `develop` conserva la condición de entrada del roadmap. El acceso a Replay API y las capturas quedan pendientes.

Cada hilo de jugada guarda `review.version = 1`, partida y segundo entero del reloj de juego. Puede conservar una referencia a una anotación del mismo instante, a un evento reconciliado y a una versión del ejercicio. Al crear el hilo el servidor comprueba esos vínculos dentro del perfil. Si cambia la cronología o se mueve la nota, la conversación conserva su instante y el servidor vuelve a comprobar las referencias antes de usarlas. El jugador puede identificar una respuesta terminada como conclusión del punto. El cambio del plan sigue su propio proceso de aprobación.

El bloque de conversaciones usa `web_coaching.version = 2` cuando contiene una jugada. Se mantiene la lectura de la versión 1 sin asignar instantes a conversaciones anteriores. La copia completa mantiene el contenedor 3 y la segmentada el 4. En esta última cada bloque de chat transporta un hilo. El lector anterior rechaza la versión 2 para evitar perder el vínculo. Para revertir, conservar una copia previa y abrir los datos con revisiones únicamente en una versión compatible.

Las sugerencias locales usan la cronología reconciliada. Pedir al Coach que las priorice añade los candidatos validados al turno de texto. Cada respuesta recupera como máximo dos conversaciones de jugada distintas del perfil por coincidencia de ejercicio o por al menos dos términos de la consulta. La selección es léxica y puede omitir sinónimos. Los fragmentos conservan su origen, confirmación y vigencia de la evidencia. La ausencia de versión se declara desconocida.

### Control local y condición de activación

El host instalado usa Tauri con WebView2 y un servicio Node local. El servicio mantiene el vínculo en memoria y limita TLS al recurso de reproducción. WebView2 conserva su origen local y no recibe certificados ni acceso de red adicional. El servidor resuelve el perfil y la partida terminada. Cada operación exige el vínculo de esa sesión y una comprobación independiente del modo y de la identidad antes y después de comunicarse con el juego. Durante los ensayos, la confirmación manual solo suple la ausencia de identificador en una repetición ya verificada.

La [documentación de Riot](https://developer.riotgames.com/docs/lol#replay-api) describe el reloj y los controles, sin garantizar una prueba de modo ni un identificador estable en playback. El adaptador de verificación y la raíz de confianza deben validarse en Windows antes de instalar el servicio de reproducción. Sin ese adaptador no se publica la capacidad de control ni se sondea el puerto automáticamente. Sin vínculo solicitado, la única conexión al juego es el diagnóstico TLS solicitado por el jugador. El ensayo independiente de OpenAPI queda fuera de la aplicación. La interfaz mantiene el marcado manual. La vuelta desde una revisión vinculada se excluye de la sincronización incluso si se detectó la desconexión antes de recuperar el foco.

El verificador del host debe acreditar por separado reproducción descargada, ausencia de partida en curso y ausencia de espectador en directo en la misma instancia. Una señal ausente o contradictoria invalida el vínculo. Repetir la verificación tras identificar el propietario del socket TLS y antes del primer byte HTTP. Un ensayo independiente puede contrastar marcadores de arranque en registros locales ya cerrados. Esos archivos son modificables y carecen por sí solos de autoridad sobre la conexión actual. No se incorporan al producto. En la aplicación las operaciones de League Client API se limitan a la preparación y apertura y a las lecturas acotadas de estado para diagnóstico y control descritas a continuación.

### Preparación de imágenes sin acceso al escritorio

El host coordina una secuencia exclusiva por vínculo. Usa solo la ventana que el adaptador acredite para la instancia de repetición y vuelve a comprobarla antes y después de cada captura. Para ensayar el manejo de memoria se usa un búfer RGBA de hasta 1920 × 1080 por instante y una miniatura de hasta 320 × 180. Son límites de preparación local. El formato de transporte y sus límites se verificarán por separado con el puente. La selección se invalida al cancelar, cerrar, cambiar de perfil, fallar o preparar otra. La restauración del reloj se intenta aunque se cancele la selección, siempre que se pueda verificar todavía el vínculo original.

La indicación del catálogo de modelos y la capacidad del puente son independientes. El catálogo puede anunciar imágenes sin que el transporte pueda enviarlas. Si falta cualquiera de las dos verificaciones se conserva el texto sin enviar automáticamente. El adaptador nativo y la transferencia visual quedan desconectados durante el ensayo sintético.

### Contrato del turno visual de 3.2

El ensayo de 480 × 270 perdió detalle. El formato del puente conserva la resolución de la vista local hasta 1920 × 1080 sin reducir, con RGB opaco, filtro horizontal Sub por fila y zlib en base64 canónico. El puente limita el resultado de la descompresión a la longitud exacta, rechaza bloques adicionales y reconstruye un PNG sin metadatos. Cada turno completo se limita a 2 000 000 bytes UTF-8. Si no cabe, pedir retirar capturas o continuar por texto. El detalle de la escena puede hacer que incluso una imagen supere el límite. Nunca recortar, degradar, dividir ni reenviar la selección automáticamente.

El servidor de escritorio es el único emisor autorizado. Solo tras confirmación, añade a /turn un objeto replay con duration, point, phase, confirmed y frames. Los segundos se cotejan en orden con los de las fuentes autorizadas del turno. En fase initial todos deben ser anteriores a point. El cliente web no puede proponer píxeles. La lectura HTTP determina el tamaño real. Solo un modelo con capacidad visual explícita y un puente de escritorio autenticado admiten imágenes. Un turno visual usa un hilo efímero nuevo, sin reanudación ni reutilización por el siguiente turno. Recuperar por identificador de ejecución sin adjuntos. Conservar en SoloQ solo referencias temporales, texto y contadores. El alcance del borrado local no incluye al proveedor.

### Ensayo anterior del formato visual de 3.2

La selección queda en el host, ligada a perfil, partida, duración, vínculo e identificador aleatorio de preparación. El host debe obtener las capacidades del modelo y del transporte de fuentes internas. Solo acepta ambas afirmativas. La confirmación enumera exactamente los segundos que quedan tras las retiradas, en el mismo orden. Se comprueba de nuevo la instancia. Consumir la selección elimina los originales y miniaturas incluso si falla la codificación. Cancelar durante la comprobación borra los búferes sin esperar su resultado. Si se transfiere una miniatura, el receptor se responsabiliza de borrar su copia.

Para el ensayo se reduce cada imagen por vecino más próximo, sin ampliar, a un máximo de 480 × 270. Se exige opacidad en cada píxel enviado. El objeto contiene únicamente time, width, height y rgb, con tres bytes por píxel en base64 sin relleno. Así se acota el tamaño incluso con ruido. El puente valida la lista, contrasta los segundos confirmados y construye PNG sin metadatos ni rutas. La cadena de base64 y los bytes inmutables de Python se liberan al perder sus referencias. No se garantiza el sobrescrito de esas copias.

Antes de conectar el servicio hay que comprobar la legibilidad, medir el cuerpo completo en UTF-8 contra MAX_BODY (2 000 000 bytes), enlazar el inventario autorizado del turno y evitar que el contenido llegue a errores, registros o mecanismos de reintento. El tamaño real debe proceder del lector HTTP. Si se supera el límite, ofrecer retirar imágenes o seguir por texto sin envío automático. El ensayo no añade rutas, no habilita capacidades y no llama al proveedor.

### Diagnóstico de conexión del candidato

En el clon Windows, antes del vínculo, el jugador puede solicitar una comprobación puntual desde una partida terminada. Separar esta capacidad del control. El servicio local valida sesión, perfil activo y partida y ejecuta el protocolo TLS con cuenta estándar, raíz pública fijada y propietario del extremo servidor comprobado antes y después. No sondear automáticamente, transmitir HTTP al juego ni deducir modo, versión o identidad de partida del resultado. Devolver solo un estado cerrado y mantener el marcado manual. El instalador queda fuera del ensayo.

### Preparación automática y reversible del candidato

El jugador inicia la revisión explícitamente desde una partida terminada. Navegar por la ficha no cambia League. Limitar la operación a la instalación local del host y al perfil activo. La web nunca propone archivos, rutas ni valores de configuración. No elevar permisos. No editar mientras se ejecuta el juego. Conservar una activación preexistente. Si se cambia un cero o se añade una clave ausente, guardar primero una marca local recuperable, vinculada a la instalación y sin copiar el archivo al perfil. Conservar los demás ajustes, codificación y saltos de línea. Ante ambigüedad, enlaces o conflicto, abstenerse de escribir.

Al terminar, salir de la revisión o cambiar de perfil, restaurar solo el cambio propio. Si el juego sigue abierto o el archivo está ocupado, reintentar con SoloQ abierto o en el siguiente inicio. Una solicitud atrasada no debe terminar otra revisión. La configuración pertenece a la instalación y es independiente del vínculo. La activación no prueba el modo, la versión, la identidad de la partida ni la disponibilidad efectiva en un proceso ya iniciado. Mantener el marcado manual.

### Abrir la repetición desde el candidato

El jugador pide abrir una repetición de una partida terminada. Usar la [League Client API](https://developer.riotgames.com/docs/lol#league-client-api) del cliente abierto solo para ese flujo. La API del cliente no ofrece garantías de estabilidad. El [esquema comunitario](https://www.mingweisamuel.com/lcu-schema/lcu/openapi.json) orienta las pruebas, sin acreditar compatibilidad. Documentar para el portal las operaciones y su uso. No enviar información a terceros desde el diagnóstico ni incorporar esta capacidad al instalador.

Resolver la partida y la cuenta en el servidor local del perfil activo. Comprobar región, cuenta y disponibilidad en el cliente antes de solicitar acciones. Limitar la conexión al extremo local autenticado del cliente de esa instalación. Mantener la sesión solo en el host, con certificado validado, identidad de proceso comprobada y rutas cerradas. No aceptar comandos, URL, archivos ni credenciales desde la interfaz. No leer argumentos de procesos ni iniciar ejecutables.

Consultar metadatos. Si falta la entrada y existen los datos de partida necesarios, pedir al cliente que la cree. No equiparar una respuesta desconocida o un fallo de transporte con una repetición caducada. Solicitar como máximo una descarga por acción y esperar de forma acotada. Solo preparar Replay API al poder abrir la repetición. Verificar de nuevo el cliente antes de abrir. Cancelar la espera al salir o cambiar de perfil. Una orden ya aceptada por League puede continuar allí. Si falla la apertura, aplicar la recuperación de 2.3. Mantener la apertura manual y la revisión por texto.

Tras la aceptación, comprobar durante un máximo de diez segundos si la misma instancia del cliente indica reproducción, sin partida activa y con la misma versión del cliente antes y después. Consultar solo su configuración de repeticiones, hasta cinco veces. No repetir la orden de apertura. Conservar la revisión preparada si League acepta la solicitud pero no confirma la reproducción. La aceptación del lanzamiento, la indicación de reproducción del cliente y el reloj son evidencias distintas. Ninguna por sí sola autoriza playback. Para 2.1 sigue haciendo falta vincular la evidencia al proceso correcto, excluir directo y espectador y validar la versión.

### Contraste de modo fuera del candidato

En un ensayo puntual de Windows iniciado por el jugador, comparar la fase de juego y los indicadores de repetición y partida del cliente de League en dos muestras. Limitar la sesión local al transporte TLS del candidato y a GET de configuración de repeticiones y fase, sin identificador de partida. No abrir una conexión al juego, pedir información de jugadores, leer argumentos o registros, cambiar ajustes ni guardar resultados. Restringir la salida a categorías conocidas. Descartar resultados parciales ante cambio de proceso o de estado.

Antes y después de las lecturas contrastar el inicio y PID de ambos procesos, el propietario de la escucha local 2999, el padre del proceso del juego y, si Windows permite leerla, la versión del ejecutable de la instalación. Una relación de parentesco o una coincidencia de versión son indicios. La [documentación de Windows](https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-process) advierte de la reutilización de PID. Si falta un dato conservar su ausencia. La etiqueta del jugador solo describe la muestra. Nunca transformar la tabla en una autorización para enviar HTTP o capturar. Si los modos coinciden, descartar esos indicadores como criterio suficiente.

### Comprobación vinculada a la solicitud de apertura

Conservar en el host, solo mientras esté preparada la revisión, el perfil, la partida, el token interno, el intervalo de apertura, la versión y la identidad del cliente. Exigir una orden de apertura aceptada seguida de reproducción indicada por el mismo cliente. Al terminar, cancelar, cerrar o cambiar de perfil, invalidar la referencia y abortar una prueba en curso. Sin referencia, conservar el diagnóstico TLS básico.

Al pulsar el botón de comprobación, el servidor resuelve el perfil y la partida terminada. Antes y después de la prueba de conexión comprobar el mismo cliente local y su configuración de repeticiones y fase de juego. Aceptar como indicios únicamente reproducción afirmativa, partida negativa, fase None, sesión iniciada, sin actualización y con versión estable. Descartar espectador, directo e incertidumbre. No deducir correspondencia de partida de estos indicios.

Comprobar que Windows indica un único proceso del juego iniciado durante esa apertura, hijo del mismo cliente y propietario del extremo servidor antes y después de TLS. Contrastar la ruta del ejecutable mediante consulta limitada de Windows y los cuatro componentes de versión del archivo de la instalación sin seguir enlaces. Separar ausencia de ruta, archivo, formato y discrepancia de versión. El diagnóstico por sí solo no registra playback, sondea en segundo plano, controla ni captura. La prueba no acredita por sí sola el contenido de la partida. La medición real en Windows precede a la instalación del adaptador.

### Vínculo explícito durante los ensayos del candidato tras linkedTls

Tras el resultado positivo de Windows, habilitar en el candidato la solicitud de vínculo exclusivamente para la ficha que conserva la apertura confirmada. El botón de diagnóstico sigue siendo independiente. No registrar el adaptador en web, instalador ni al abrir por cuenta propia. Sin vínculo conservar la revisión manual y la gestión reversible de Replay API.

El servicio crea al solicitar el vínculo una sesión de comprobación limitada a la apertura, perfil y partida. Volver a acreditar el proceso hijo de la instalación, versión, hora de inicio y escucha. Al solicitar el vínculo, identificar una vez la escucha con la comprobación aislada utilizada en el ensayo de OpenAPI. Exigir que su PID y hora de inicio coincidan con la instancia de la apertura. Una escucha no acredita una conexión establecida. En cada solicitud contrastar la pareja exacta de extremos TCP de esa conexión, exigiendo que su propietario siga siendo la misma instancia. Mantener el auxiliar de Windows por tuberías privadas durante el vínculo para evitar arrancar PowerShell por cada lectura. Solo recibe el puerto efímero de una conexión local del host o una petición de comprobar la misma instancia. Ante interrupción, respuesta inválida, tiempo agotado o cambio, cerrar el vínculo y sus recursos. No acceder a memoria ni argumentos del juego.

Comprobar el modo con la sesión TLS del mismo cliente y las dos lecturas de estado permitidas (configuración de repeticiones y fase). Comprobar el extremo servidor de cada conexión al juego tras TLS, volver a verificar modo e instancia inmediatamente antes del primer byte HTTP y comprobarlos al recibir la respuesta. Aceptar únicamente GET y POST de playback. Un GET inicial permite comprobar el reloj. Aceptar solo los campos observados de playback. Cualquier campo nuevo, incluido un identificador de partida, requiere revisar el contrato antes de permitir control. Si el juego no identifica la partida, el vínculo queda pendiente de confirmación humana antes de sondear o permitir cualquier modificación. No sustituir el modo por una confirmación humana ni derivar el identificador de la orden de apertura. No reintentar órdenes perdidas.

Terminar, cambiar de perfil, abandonar la ficha o perder la instancia invalida los enlaces y cancela las solicitudes pendientes. Invalidar también las solicitudes de vínculo anteriores al último cambio de apertura, incluso para la misma partida. Liberar el auxiliar tras dos minutos sin operaciones. La orden de desvincular no cierra el juego. La restauración del ajuste se mantiene a cargo de la preparación. El candidato no instala capturador ni transporte de imágenes.

La ficha distingue las etapas de apertura, cliente, modo, auxiliar, propiedad de la conexión, TLS y respuesta del reloj. El host conserva la etapa únicamente durante la solicitud. El servidor convierte categorías conocidas en mensajes fijos y descarta detalles del sistema y del juego. Una respuesta del auxiliar que no se ajuste al protocolo invalida el vínculo. Ensayar las tuberías de Node y PowerShell con una instancia sintética sin conectarse a League.

### Discrepancia de la escucha

Separar una única fila con propietario positivo distinto del juego estable de una consulta fallida, vacía, ambigua o sin propietario conocido. El host solo transmite una categoría cerrada. Terminar el intento antes del auxiliar, TLS del juego y cualquier lectura de playback. No usar la coincidencia del nombre de otro proceso como autorización. Para investigar el origen, comparar en un ensayo voluntario las muestras anterior, durante y posterior a la reproducción. Contrastar PID e inicio solo en memoria. Limitar la salida a categorías y omitir rutas, argumentos y nombres libres. El ensayo no concede control.

Tras observar al mismo propietario ajeno antes, durante y después de una repetición, aprovechar la comprobación voluntaria de la ficha. Sin juego ni referencia de apertura, consultar solo la escucha de `127.0.0.1:2999` y volver a comprobar la ausencia del juego. No inferir disponibilidad futura, autoría, causa de la ocupación ni estado de Replay API. Ante errores de acceso, cambios de proceso o filas ambiguas, conservar la incertidumbre.

Con juego, exigir coincidencia de la escucha IPv4 con la misma instancia antes de preparar TLS y repetir la comprobación justo antes de abrir TCP. Si hay una discrepancia positiva, contrastar pasivamente solo `[::1]:2999` para saber si Windows atribuye esa escucha al juego. No enviar tráfico a IPv6 ni buscar otros puertos. Si falta ese indicio conservar la discrepancia IPv4 sin concluir nada sobre IPv6. Con coincidencia IPv4, conservar las comprobaciones del extremo establecido antes y después de TLS y todas las condiciones adicionales de la apertura. No consultar nombres de propietarios ajenos ni devolver PID, hora de inicio o detalles del sistema.

Si la consulta IPv4 termina sin filas con el juego abierto, volver a verificar la instancia y distinguir ese resultado de un fallo de TCP tras comprobar la escucha. El uso del puerto por el editor observado en una muestra no identifica al propietario de otra muestra. Configurar el contenedor para ignorar el reenvío automático de 2999 sin afectar al servidor de desarrollo. Aplicar la misma preferencia en el espacio de trabajo local existente sin publicar sus ajustes. No cerrar reenvíos existentes ni cambiar la configuración global del editor.

### Comprobación puntual de ventana antes de activar 3.1

Usar el mismo canal serializado que el reloj y solo un vínculo confirmado. En Windows x64 con cuenta estándar, enumerar dos veces las ventanas superiores del proceso verificado por PID e inicio. Exigir una sola visible, sin minimizar ni ocultar por DWM, con superficie cliente positiva, mismo identificador, hilo y dimensiones. Descartar ventanas auxiliares con propietario o estilo de herramienta. Una consulta fallida impide confirmar. No leer títulos, contenido ni escritorio. Aceptar solo estados cerrados en el host. La comprobación no guarda una selección reutilizable. Antes de capturar habrá que volver a comprobar la ventana, el modo y la instancia dentro de la propia operación y validar los píxeles.

### Interfaz de revisión al cerrar el cambio

Los diagnósticos de conexión, escucha y ventana y los ensayos de captura son temporales. Al terminar las pruebas de los controles, retirar de la ficha y de sus estados secundarios todos los botones, paneles, instrucciones y resultados de prueba, incluidos los accesibles por teclado o lector de pantalla. Mantener las comprobaciones internas de seguridad y las pruebas automatizadas fuera del recorrido del jugador.

En la revisión guiada y libre, mostrar la acción que corresponde al estado actual. **Abrir repetición** inicia una única operación para el perfil y la partida. Si hace falta, descargar con League. Preparar Replay API en segundo plano, abrir y esperar de forma acotada al reproductor. Verificar la sesión y vincular automáticamente sin pedir al jugador que confirme la partida. Mostrar el reloj y las acciones de pausa o reanudación, salto y marcado según su disponibilidad.

El candidato actual requiere confirmación cuando falta el identificador. Para completar 4.2, acreditar en Windows una señal fiable que asocie la partida con la instancia verificada. La orden de apertura y el modo por sí solos son insuficientes. Si falta evidencia, impedir el control y la captura. Al cerrar la repetición, incluso con SoloQ en segundo plano, detener el reloj, cancelar operaciones, invalidar respuestas tardías y liberar el vínculo y sus auxiliares. Restituir únicamente el cambio propio de configuración sin exigir volver a la ficha ni pulsar Terminar. La limpieza debe tolerar avisos duplicados y permitir una nueva apertura.

Si falla el vínculo, explicar en lenguaje cotidiano qué se puede hacer y ofrecer seguir manualmente sin perder la pregunta. Conservar los avisos útiles sobre privacidad, imágenes y consumo. La aceptación de los controles por separado no acredita esta revisión final.

### Ensayo local de una miniatura en pausa

Antes de conectar adjuntos al Coach, permitir en el candidato una prueba puntual solicitada expresamente con el reproductor en pausa. Windows Graphics Capture se limita a la ventana verificada por el auxiliar. No ofrecer selección de escritorio, monitor o ruta. Repetir las comprobaciones de ventana, modo, instancia y reloj. Ante un cambio, imagen negra, tamaño excesivo o fallo del sistema, descartar. No realizar saltos ni enviar órdenes que alteren la reproducción.

Conservar los píxeles originales en la vista local hasta 1920 × 1080. Para superficies mayores, hasta 3840 × 2160, reducir proporcionalmente en el auxiliar mediante promedio ponderado por área para conservar las líneas finas. Limitar el canal local sin caché a 8 294 400 bytes RGBA por imagen más cuatro bytes de dimensiones antes de base64. El formato experimental de 480 × 270 resultó ilegible en Windows. Mantener el transporte visual deshabilitado hasta validar una representación legible dentro del presupuesto del turno. Presentar cada imagen de la selección en memoria, separada del chat. Abrir un visor modal que cubra la ventana de SoloQ, independiente del ancho de la ficha. Reservar 56 px superiores para el instante y Cerrar. Centrar la captura en el resto con un margen de 8 a 16 px. Usar la menor escala entre ancho y alto disponibles respecto al original sin imponer 16:9, recortar ni estirar. Escape o Cerrar devuelve el foco a la miniatura. Limpiar el lienzo ampliado al salir o perder la selección. No volver a capturar, cambiar el reloj ni crear archivos. Esta prueba temporal de 3.1 no permite adjuntar ni acreditar soporte visual del proveedor. Retirarla con los demás ensayos en 4.2.

### Captura detrás de SoloQ y recuperación de la minimización

La [muestra de Microsoft](https://github.com/microsoft/Windows.UI.Composition-Win32-Samples/blob/master/cpp/ScreenCaptureforHWND/README.md) distingue enumerar una ventana minimizada de capturarla. Una ventana cubierta se captura por su identificador sin moverla. Si la única ventana comprobada está minimizada, la acción explícita de captura permite restaurarla sin activarla y volver a minimizarla al terminar. Mantener el vínculo, el proceso y su inicio, el identificador de ventana y el hilo. Volver a comprobar la superficie restaurada antes de iniciar una sesión nueva. No reutilizar imágenes anteriores.

Un auxiliar separado custodia la restitución incluso si muere el proceso de captura. Ante un cambio de identidad o si el jugador toma el control de la ventana, no actuar sobre ella. Si se pierde la comprobación, descartar el resultado. No hay alternativa de captura de pantalla. Ensayar por separado el caso cubierto y el minimizado, con fallo, cancelación y salida. Mantener 3.1 abierta hasta comprobar el comportamiento en Windows.

### Selección manual de miniaturas en el candidato

Tras comprobar la vista previa individual, permitir conservar en memoria hasta tres miniaturas de segundos distintos durante la misma revisión. Cada imagen requiere una pausa y una acción del jugador. La reproducción y los saltos manuales conservan la selección para poder elegir otro instante. No se programan saltos automáticos en este ensayo. Mostrar el botón durante la reproducción e indicar que se necesita una pausa. Identificar cada imagen por el reloj verificado y permitir retirarla por separado o cancelar todo, incluso con una respuesta en curso.

Descartar al cerrar, perder el vínculo, cambiar de perfil, partida o conversación, o fallar una captura. No aceptar imágenes tardías de la selección cancelada. El ensayo no prepara un adjunto enviable. Indicar que las imágenes son locales y que su eventual envío puede consumir más cuota. Para 3.2 siguen siendo obligatorios el alcance del turno en el servidor, las capacidades y la confirmación expresa.

Cada solicitud de miniatura lleva un identificador aleatorio. Cancelar comunica el mismo identificador y vínculo al host. Solo se interrumpe el auxiliar de imagen correspondiente. Las comprobaciones de modo y reloj siguen su curso y mantienen el vínculo si son válidas. Ignorar la respuesta en la interfaz incluso si la cancelación llega al host demasiado tarde.
