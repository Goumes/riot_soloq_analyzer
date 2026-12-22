# Pruebas que quedan para el jugador

Usa una compilación Windows x64 que incluya esta rama y una cuenta estándar. Haz una copia previa del perfil. Usa partidas terminadas. No necesitas abrir League, activar Replay API ni enviar imágenes. Si aún no tienes esa compilación, espera a que esté disponible. La versión RC.6 no acredita este cambio.

## Recorrido sin consultas

Para iterar en el clon preparado, cierra SoloQ y abre `.\.tools\SoloQ.cmd` después de actualizar la web. Registra el SHA de la web y el del host por separado. Para validar el paquete final, usa el [candidato comprobado en Windows](../../../docs/desktop-local.md#abrir-la-build-comprobada-por-ci) con el código del mismo SHA que figura en su manifiesto. Mantén separado el perfil de prueba.

1. Abre Revisión en una partida terminada. Comprueba que ves jugadas sin vincular un vídeo ni iniciar una sesión. Si faltan señales verificables, prueba el marcado manual. Antes de elegir una jugada, explica qué quieres observar y por qué. Anota si dos opciones te parecen indistinguibles o si alguna anticipa el resultado.
2. Avanza a la segunda jugada, escribe una pregunta sin enviarla y empieza una nota. Abre Cronología, elige una compra y guarda otra nota. Retoma la guía y comprueba la pregunta y la nota pendientes. Marca 0:00 y después dos consultas distintas a 12:34 si la partida es suficientemente larga. Escribe algo diferente en cada una. Vuelve a la primera y comprueba el borrador.
3. Quita una jugada, recupérala y comprueba su lugar y su pregunta. Vuelve a quitarla, espera al guardado, cierra la aplicación y prueba a recuperarla después de regenerar la guía.
4. Si tienes un vídeo, ábrelo y comprueba que puedes leer y escribir junto al reproductor. Estrecha la ventana y usa el teclado para volver a la lista y al chat. Si tienes otro perfil de prueba, comprueba que sus borradores son independientes.

## Segunda iteración de la ficha

El jugador confirmó que la revisión integrada mejoró el recorrido. Pidió retirar el acceso principal al vídeo manual, reducir la captura de notas y suprimir la pestaña técnica. Queda pendiente el enlace a una repetición oficial real.

Prueba una nota general y otra desde una jugada. Escribe «Quería rotar. Podría haber esperado.» sin rellenar otros campos. Reabre la ficha y revisa la nota guardada. Comprueba si puedes retomar lo importante sin volver a explicar el contexto. Prueba también a editar la duda general, asignarle 0:00 y pulsar «Revisar». Escribe una pregunta sin enviarla y vuelve a la misma nota para comprobar el borrador. Con el Coach conectado, pide primero valorar la decisión y después «veamos qué pasó». Solo en ese segundo paso debe usar tu nota retrospectiva.

## Con el Coach conectado

Estas consultas pueden consumir cuota. Anota el modelo y el esfuerzo si aparecen. Deja el coste como desconocido si no se muestra.

1. Escribe «Quería ir al dragón. ¿Qué coste tenía dejar la línea?». Si te pide conectar ChatGPT, hazlo sin salir de la jugada. Comprueba que queda el texto y que tienes que enviarlo tú. Amplía el chat mientras responde y vuelve. Comprueba si puedes seguir leyendo donde estabas.
2. Si el Coach pregunta por la oleada, visita otra jugada y vuelve. Responde «No me acuerdo» sin repetir la premisa. Comprueba si compara alternativas sin inventar el estado de la línea. Prueba «Dame una pista» y «Explícamelo tú».
3. Pregunta por qué se eligió el instante. Distingue la señal previa del motivo de selección. Pide «Veamos qué pasó» y comprueba si el Coach separa la decisión del resultado. Vuelve a preguntar por la decisión inicial desde Coach de IA.
4. Prueba «Quiero practicar rotaciones» y «Quita el foco». Comprueba si puedes seguir con tus consultas anteriores y si el plan permanece intacto. En Inicio, Entrenamiento y Evolución comprueba que el contexto corresponde a cada pantalla.
5. En una partida posterior anota si identificaste la señal sin ayuda, con pista o si faltó una ocasión comparable. Esta última opción deja la ejecución sin evaluar.

## Respuesta para retomar

- Compilación o SHA, Windows y modelo si lo conoces.
- Qué punto pudiste retomar y si cambió algo al reabrir.
- Qué intervención te ayudó, dónde querías interrumpir y si pudiste hacerlo.
- Qué dato inventó o reveló antes de tiempo, si ocurrió.
- Señal que aplicaste después y ayuda necesaria, o «sin ocasión».
- Dictamen de utilidad y un cambio concreto que te gustaría probar.

Basta una descripción anónima. La prueba de capturas sigue fuera de este recorrido.

## Ensayo del jugador del 22 de diciembre de 2026

Windows x64, candidato `0346cf6` con componentes locales de RC.6 y almacén de prueba separado. El jugador confirmó el arranque vacío, la restauración segmentada y el acceso a la guía. No se ha verificado el puente actualizado con esta combinación.

**Prueba 1 · Exploración.** Se abrieron seis puntos y sus hilos. El jugador calificó la información de genérica y robótica. Los seis mostraban «Evento registrado» y se concentraban en menos de ocho minutos. La guía no permite decidir qué revisar. La antigüedad de la muestra se muestra con decimales excesivos. La aceptación de utilidad sigue pendiente.

Para repetir 3.1 y 5.1, comprobar si el jugador puede elegir un punto y explicar su motivo antes de abrirlo. Mostrar una señal previa verificable y una pregunta concreta sin adelantar el resultado. Permitir consultar por separado qué ocurrió y por qué se eligió el instante. Revisar la distribución temporal y mostrar una antigüedad aproximada legible. Conservar el acceso sin inferencia.

**Lenguaje de la revisión.** El jugador indicó que «evento», «Match-V5» y otros detalles técnicos no le ayudan a decidir. En la próxima prueba, comprobar que la vista principal presenta el momento, el motivo y qué observar en lenguaje de juego. Reservar la fuente, la lista de eventos y la paginación para una consulta opcional. Si falta información que cambia el consejo, explicar qué se desconoce y por qué importa. El jugador debe poder empezar sin interpretar términos técnicos ni abrir los detalles.

**Prueba 2 · Conexión.** El primer envío desde Vídeo pidió conectar ChatGPT «desde esta pantalla», pero el botón está en Coach de IA → Coach integrado. El turno quedó bloqueado antes de la inferencia. Verificar que se pueda ir a conectar y regresar al mismo punto con el borrador y la modalidad intactos.

**Prueba 2 · Recuperación y navegación.** El jugador quitó por accidente el primer punto y no encontró cómo recuperarlo. Vio las mismas jugadas en la guía y en «Retomar». Pide una navegación única. Hoy volver a añadir el hilo lo coloca al final como selección manual. Para repetir la prueba, comprobar que cada jugada de la guía aparece una sola vez, abre su conversación y permite reanudarla desde el mismo lugar. Separar la acción de quitar de la de abrir. Ofrecer deshacer y recuperar después el punto con su orden, motivo, conversación y borrador. Mantener accesibles las consultas libres sin duplicar la guía.

**Prueba 2 · Contexto de la conversación.** El jugador pide retirar del recorrido de revisión el listado técnico, los códigos de eventos, las páginas y los recuentos de omisiones. Esto precisa la observación anterior sobre lenguaje. El Coach debe gestionar esa información internamente y mencionar solo lo que cambie la decisión, en lenguaje de juego. Si falta un dato decisivo, explicar la duda concreta o preguntar por él.

En una ventana densa, la valoración inicial seleccionaba los 12 registros más antiguos y dejó 47 fuera de la selección. La interfaz mostraba varias compras y destrucciones de objetos. Verificar con una prueba sintética que el Coach conserva los hechos previos pertinentes y cercanos al punto aunque haya ráfagas de eventos poco relevantes. Mantener la trazabilidad interna y excluir el desenlace. El jugador debe poder continuar sin consultar una cronología técnica.

**Prueba 2 · Primera respuesta real.** El jugador logró enviar la pregunta. El Coach propuso comparar presión y vuelta a base a partir del oro disponible y preguntó por la oleada sin darla por conocida. Atribuyó la elección del instante a la ventaja económica aunque el selector no usa ese criterio. Distinguir el motivo real de selección del tema que resulta útil explorar sin revelar el desenlace. La instrucción del servidor exige citar la fuente técnica y el recorte, en conflicto con el lenguaje solicitado. La ficha muestra marcas de formato literales. Comprobar la continuidad al responder a la pregunta del Coach sin repetir el contexto, incluso si el jugador no recuerda la situación. La fase inicial actual omite turnos anteriores.

## Correcciones tras el ensayo de notas

El jugador acepta el resto del recorrido ensayado. Confirmó que la nota general conserva la fecha y carece de minuto cuando no ha seleccionado una jugada. Encontró dos incidencias. No pudo eliminar una nota existente y el Coach siguió valorando solo el contexto previo al pedir el desenlace junto con una mejora. Para repetir, cancelar y después confirmar la eliminación de una nota de prueba y pedir «Ahora veamos qué pasó y qué podría haber hecho mejor» en una jugada con hechos posteriores registrados.
