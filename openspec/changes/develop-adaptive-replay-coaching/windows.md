# Pruebas que quedan para el jugador

Usa una compilación Windows x64 que incluya esta rama y una cuenta estándar. Haz una copia previa del perfil. Usa partidas terminadas. No necesitas abrir League, activar Replay API ni enviar imágenes. Si aún no tienes esa compilación, espera a que esté disponible. La versión RC.6 no acredita este cambio.

## Recorrido sin consultas

1. Abre una partida en Vídeo y elige «Rotaciones» en «Foco de la guía». Pulsa «Preparar guía». Comprueba que explica la falta de oportunidades verificables sin penalizarte. Un objetivo registrado no demuestra que pudieras rotar.
2. Fija 0:00 y añade la jugada a la guía. Repite con 12:34 en una partida suficientemente larga. Escribe una pregunta sin enviarla. Elige «Dame una pista».
3. Fija otro instante a mano y escribe otra pregunta. Vuelve al punto pendiente. Comprueba el tiempo, el texto y la modalidad. Espera al guardado, cierra y abre la aplicación. Retoma la guía y después la consulta libre. Comprueba que no se mezclan las preguntas.
4. Si tienes otro perfil de prueba, comprueba que al cambiar de perfil no aparecen estos borradores. No compartas la copia, identificadores ni historial.

## Con el Coach conectado

Estas preguntas sí pueden consumir cuota. Anota el modelo y el esfuerzo si aparecen. Deja el coste como desconocido si no se muestra.

1. En «Valorar sin desenlace», pregunta «Quería ir al dragón. ¿Qué coste tenía dejar la línea?». Prueba «Pregúntame primero» y «Respuesta directa». El primer modo debería pedir una señal relevante y el segundo comparar opciones sin exigir respuestas previas. En esta fase cada consulta es independiente. Incluye el contexto que quieras compartir en la pregunta actual.
2. Prueba «No recuerdo la oleada. Quería cubrir la retirada, ¿qué opciones tenía?». Comprueba si distingue tu relato de la cronología y admite lo desconocido. Una muestra a 12:00 tiene 34 s de antigüedad a 12:34.
3. Elige «Contrastar consecuencias» y pregunta «¿Qué ocurrió después y qué practicarías?». Comprueba que diferencia una decisión razonable de un resultado favorable y que el plan sigue intacto.
4. En otra partida, anota si identificaste la señal sin ayuda, con pista o si faltó una ocasión comparable. Esta última opción deja la ejecución sin evaluar.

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
