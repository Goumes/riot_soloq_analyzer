# Tasks

## 1. Investigación y criterios de evaluación

- [ ] 1.1 Al activar el cambio en el roadmap, contrastar versiones y contratos con review-replays-with-coach y personalize-training-loop. Registrar la cobertura de las fuentes y las restricciones pendientes según [research.md](research.md). Mantener independiente el recorrido manual.
- [ ] 1.2 Preparar los cuatro casos sintéticos del experimento A con referencias esperadas, dos perfiles, segundo cero y datos incompletos. Comparar la selección actual con la propuesta y registrar omisiones, solicitudes, bytes y límites.
- [ ] 1.3 Acordar cómo se reconocen oportunidades, ayudas y evidencia suficiente por competencia antes de clasificar progreso. Documentar ejemplos fronterizos y diferencias entre roles, campeones, parches y versiones del ejercicio.

## 2. Reconstrucción temporal

- [ ] 2.1 Probar en dominio y servidor el segundo 754 con muestras 720 y 780, orden incierto dentro del segundo, evento 13, cronología ausente y marcador discordante. Conservar fuentes, cobertura y antigüedad sin interpolar posiciones.
- [ ] 2.2 Inspeccionar el turno con proveedor simulado en dos partidas con desenlace contrario. Excluir fugas por marcador, título, notas, antecedentes y campos derivados. Verificar que la fase posterior revela las consecuencias sin alterar la evaluación inicial.
- [ ] 2.3 Ejecutar el experimento B antes de proponer más datos. Documentar utilidad marginal y límites de daño, visión y posiciones. Registrar como desconocida toda señal insuficiente.

## 3. Sesión y pedagogía

Tras el [ensayo del jugador](windows.md#ensayo-del-jugador-del-22-de-diciembre-de-2026), priorizar 3.4–3.7 antes de repetir 3.1–3.3 y 5.1. Conservar los identificadores de las pruebas anteriores. La primera entrega parcial documenta el comportamiento que se debe revisar.

- [ ] 3.1 Probar con teclado guía, interrupción libre, foco sin oportunidades, reapertura y retorno al punto pendiente. Verificar cero inferencias por navegación, cero imágenes y continuidad sin reproductor.
- [ ] 3.2 Comparar explicación, pregunta, pista y petición directa en la misma jugada. Probar una intención corregida, respuesta desconocida y acierto con mal resultado. Evaluar las respuestas con la rúbrica del experimento A y registrar versión de modelo y coste disponible.
- [ ] 3.3 Verificar que el cierre identifica fortalezas y prioridad cuando hay evidencia, propone una práctica medible y conserva el plan hasta aceptación. Probar rechazo, propuesta pendiente y acuerdo sustituido.

### Rediseño acordado para la siguiente entrega

- [ ] 3.4 Extraer la conversación compartida de Coach de IA. Probar formato, referencias, escritura siempre accesible, respuesta progresiva, conexión desde el borrador, cancelación, recuperación y reintento. Ampliar y volver con un turno activo sin duplicar solicitudes. Conservar las propuestas y la selección de modelo del chat principal.
- [ ] 3.5 Integrar el chat junto al vídeo y la lista única del [diseño aprobado](design.md#conversación-compartida-y-distribución-en-vídeo). Probar con y sin vídeo, teclado y ancho reducido. Abrir una jugada, añadir una consulta manual, quitar por accidente, deshacer, restaurar tras recargar y regenerar. Verificar orden, motivo, estado accesible, borrador e identidad de cada hilo, incluidos dos del mismo segundo y una guía v1 restaurada.
- [ ] 3.6 Inspeccionar con proveedor simulado la pregunta por la oleada y «no me acuerdo» tras cambiar de punto y volver. Probar pista, explicación directa y petición de consecuencias por texto. Repetir 2.2 al ampliar al chat principal y volver tras un contraste. Excluir fugas entre fases, versiones, herramientas, hilos y perfiles. En una ventana densa comprobar que una ráfaga de compras no desplaza una señal previa decisiva. Separar motivo real y tema sugerido. Verificar lenguaje natural, trazabilidad consultable y ausencia de listados técnicos en mensajes y guía.
- [ ] 3.7 Reutilizar la conversación en Entrenamiento, Inicio y Evolución con su contexto correspondiente. Comprobar que la navegación no inicia inferencias, que cambiar de perfil durante un turno no mezcla respuestas ni borradores y que el plan sigue requiriendo aceptación explícita.

- [ ] 3.8 Integrar guía automática, avance y retorno, exploración por cronología e instante y notas en Revisión. Verificar enlaces anteriores, ventanas estrechas, teclado, recuperación de borradores y ausencia de consultas automáticas. Repetir el recorrido en Windows.

- [ ] 3.9 Simplificar la ficha tras el nuevo ensayo de Windows. Comprobar dos pestañas, grabación opcional, notas de una frase, contexto automático, edición previa y revisión posterior sin consultas implícitas. Recoger la valoración del jugador. Verificar el borrado con confirmación integrada y la petición conjunta de desenlace y mejora.

## 4. Seguimiento y persistencia

- [ ] 4.1 Versionar observaciones y rectificaciones por perfil. Probar duplicados, reintentos, casos asistidos y autónomos, cambio de perfil durante un turno y corrección de fuentes. Revisar todas las conclusiones afectadas.
- [ ] 4.2 Ejecutar el experimento D con casos nuevos, repetidos y excluidos. Contrastar cero aciertos con cero oportunidades, progreso con ayuda y dificultad recurrente. Verificar que el cambio de método se propone sin afirmar causalidad.
- [ ] 4.3 Ensayar en SQLite dos perfiles con identificadores coincidentes, lectura antigua, copias completas y segmentadas, referencias ausentes y reversión. Comprobar continuidad del hilo, correcciones y ausencia de capturas.

## 5. Aceptación

- [ ] 5.1 Recorrer en Windows con cuenta estándar una sesión guiada y otra focalizada sin imágenes. Registrar el dictamen del jugador sobre utilidad, libertad para intervenir y aplicación posterior. Revisar el experimento C únicamente si hay evidencia autorizada y dejar explícitos los límites visuales.
  - En la nueva compilación, sustituir los pasos del ensayo anterior basados en selectores por peticiones conversacionales. Pedir al jugador que elija una jugada y explique qué quiere observar antes de abrirla, recupere un descarte y continúe tras «no me acuerdo» sin repetir la premisa. Registrar si puede hacerlo sin instrucciones sobre controles internos.
- [ ] 5.2 Registrar SHA, entorno, muestras y revisión independiente de contratos, aislamiento y sesgos. Ejecutar quality, typecheck, lint, npm test, build antes de E2E, pruebas del puente si cambia y npm run spec:check. Verificar checks e integración antes de archivar.

## Continuidad de la implementación

Rama `feat/adaptive-replay-coaching` desde `202d4fc` y [PR #95 en borrador](https://github.com/Goumes/riot_soloq_analyzer/pull/95). Las casillas se cierran tras verificar el merge según el roadmap. La prioridad anterior de replays sigue bloqueada para control y capturas. Este trabajo solo utiliza texto.

### Primera entrega parcial

En `c214320ccfc269281f6e7581fd81bb4a65dc16d7`, Linux x64 y Node 22.23.4, pasaron 335 pruebas web, typecheck, build y las tres pruebas Playwright de `replay-review.spec.ts` con Chromium y D1 local. Quality verificó el formato sobre la base. La revisión independiente detectó pérdida del modo al retomar, campos anidados en importaciones, restauración sobre preferencias existentes y versión de antecedentes. Se corrigieron los cuatro puntos y se ensayó la restauración de borrador, modalidad y guía v1 en SQLite en ambas modalidades de copia.

- 1.1 y 1.3. Ver [contratos y criterios propuestos](research.md#activación-sobre-202d4fc). Falta validar con el jugador qué constituye una oportunidad por competencia y el mínimo para afirmar progreso.
- 2.1 y 2.2. `web/tests/coach-context.test.ts` compara entradas al proveedor simulado con desenlaces opuestos y comprueba la exclusión de herramientas. La valoración inicial se limita a la pregunta actual. El contraste recupera la última valoración inicial del hilo, si existe. El visor local pagina los eventos y el modelo recibe la primera página.
- 3.1. `web/e2e/replay-review.spec.ts` recorre dos puntos manuales, interrupción, recarga y retorno sin peticiones de inferencia. Las rotaciones requieren selección manual porque los eventos de objetivos no acreditan una opción real de salir. Queda mejorar la explicación por punto y verificar la selección de ejemplos favorables.
- 3.2 y 3.3. Falta comparar respuestas reales a ciegas y verificar la transición desde el cierre al flujo de aceptación, rechazo y sustitución del plan. La propuesta textual no cambia el acuerdo.
- 4.1–4.3. La restauración de la guía no cubre aún el registro persistente de competencias. Acordar compatibilidad de las observaciones y su historial de rectificaciones antes de activarlos, probar carrera entre perfiles y referencias ausentes y ensayar reversión.
- 5.1. [Pruebas guardadas para el jugador en Windows](windows.md). Usar una compilación que incluya la rama. El ensayo C espera evidencia visual autorizada.
- 5.2. Mantener el cambio abierto. Consultar los checks de la PR para su último SHA y verificar en develop cuando proceda. No hay cambios en el puente.

### Segunda entrega parcial · chat compartido

En `621ba280c6a310ea52fa3b6f1cd11c588180d391`, Linux x64, Node 22.23.4, SQLite de pruebas, Chromium y D1 local. Se mantienen las casillas abiertas hasta la integración. Los pasos de [Windows](windows.md) sustituyen los selectores del primer ensayo.

- 3.4. `CoachChatWidget` comparte conexión, borradores, mensajes, referencias, propuestas, modelo, respuesta progresiva y recuperación. Ampliar conserva el componente montado. El identificador de un envío sin acuse se guarda por hilo antes de consultar. Ante una interrupción se recupera el estado del servidor antes de volver a enviar.
- 3.5. Vídeo presenta una lista con marcas manuales y selección distribuida entre el principio, la mitad y el final de los candidatos por categoría. La guía v1 admite descartes opcionales. Se conservan orden, hilo y borrador por perfil. `personal-records.test.ts` prueba la lectura anterior, descartes y restauración completa y segmentada. En Chromium se ensayaron reloj local y oficial simulado, teclado, dos consultas a 12:34, deshacer, recarga, regeneración y restauración en ancho reducido.
- 3.6. `coach-context.test.ts` inspecciona el proveedor simulado con desenlaces opuestos y fuentes corregidas, retorno tras preguntar por la oleada, pista, explicación directa, contraste y vuelta a la decisión. Se recuperan hasta seis pares compatibles entre los últimos 24 mensajes. Ante procedencia desconocida solo se conserva la lectura. Una petición ambigua se mantiene en fase inicial. La ventana prioriza combates, estructuras y objetivos frente a compras. En la prueba sintética se hicieron 17 consultas, con 710 bytes iniciales y 1378 al contrastar. Falta valorar naturalidad, variedad y utilidad con el jugador.
- 3.7. Inicio permite una consulta del perfil, Evolución adjunta la comparación disponible y Entrenamiento vincula la versión del acuerdo personal, incluso si aún no hay partidas de práctica. Se probaron un cambio de perfil durante la petición de Inicio y la confirmación explícita del plan. Queda el ensayo personal de los tres contextos.
- 5.2. Pasaron quality, typecheck, lint, npm test (338 web y 5 de repositorio), build y spec:check (18 vigentes y 32 archivados). La revisión independiente de solo lectura confirmó la corrección de seis hallazgos sobre alcance al reabrir, vínculos entre ejercicios, restauración de borradores, selección al preparar revisiones, identificadores de reintento y acceso a la evidencia. La primera pasada de Chromium superó 48 de 49 escenarios. Se acotó al diálogo ampliado el selector ambiguo de «Volver» en la prueba de cancelación. La repetición detectó que la cabecera interceptaba el clic. Tras corregir la superposición y recompilar, pasaron los cinco escenarios de Vídeo, incluido el retorno y la cancelación durante una respuesta progresiva. El servidor de pruebas registró un cierre de conexión al terminar con código de salida cero.
- Continuidad. Mantener la PR #95 en borrador. Usar el SHA del manifiesto del candidato generado por `windows-desktop.yml` y recoger el dictamen de 5.1 antes de cerrar la aceptación. No hay nuevas capturas, cambios del puente ni clasificación de progreso.

### Tercera entrega parcial · Revisión integrada

En `104722c8355e7f0a5dfc139d2c240920a01e38dc`, Linux x64, Node 22.23.4, Chromium y D1 local, pasaron quality, typecheck, lint y las 51 pruebas Playwright tras compilar la web. Las siete de revisión cubren guía automática, retorno desde una compra con borradores separados, recuperación del mismo hilo descartado, consulta libre, reloj oficial simulado, teclado y ancho de 390 px sin conversación disponible. La revisión independiente detectó desajustes entre minuto e hilo, cambios implícitos en notas generales, duplicación de descartes y ausencia de retorno en ventanas estrechas. Se corrigieron antes del ensayo completo.

Para retomar 3.8, probar [el recorrido local](windows.md) en Windows, con la web de este cambio y el host de `e347f4e1d2da1d281e5fee0a4a681ea7ae8544cc`. El jugador confirmó el arranque del lanzador antes de unificar las pestañas. Falta su valoración de la navegación y la utilidad del Coach. La descarga y el lanzamiento de repeticiones quedan fuera de esta entrega.

### Cuarta entrega parcial · Notas rápidas y contraste

En `d7290c142cb05bf61d3ea96ed319c75701a8a9f1`, Linux x64, Node 22.23.4, pasaron quality frente a develop, typecheck, lint, npm test (342 web y 5 de repositorio), build, 52 escenarios de Chromium y spec:check (18 vigentes y 32 archivados). El servidor anterior ocupaba 5174 y la importación devolvió 400. La repetición usó D1 temporal en 17584 con la misma web. El servidor registró desconexiones y Playwright terminó con código cero.

- 3.9. La revisión independiente detectó mezcla de borradores al cambiar de contexto o cargar el hilo, pérdida de texto durante el guardado e instantes posteriores al fin de partida. Se separaron los borradores, se espera al hilo, se bloquea el formulario al guardar y se valida la duración. Las pruebas cubren una frase con intención y alternativa, entrada desde un objetivo, edición de una pregunta general, reapertura a 0:00 y retorno sin inferencia. El proveedor simulado verifica la exclusión inicial de la nota, el contraste y la invalidación tras una corrección.
- 5.1 y 5.2. Se comprobó el manifiesto del host Windows x64 de `e347f4e1d2da1d281e5fee0a4a681ea7ae8544cc`, su huella, Node x64 22.24.0 y las salidas web del clon. Pendiente el [ensayo del jugador](windows.md#segunda-iteración-de-la-ficha) con SoloQ.cmd. Mantener la PR #95 en borrador hasta la valoración y la verificación de integración. El recorrido oficial y las capturas siguen condicionados por review-replays-with-coach.

### Quinta entrega parcial · Ensayo del jugador

El jugador dio por bueno el resto de la revisión. Confirmó que la nota general tiene fecha. El enlace temporal depende de haber elegido una jugada. Se mantienen los dos casos.

- 3.9. Se reprodujo el rechazo HTTP 415 del borrado con el adaptador local y en el navegador. El servicio conserva la ausencia de cuerpo y la ficha envía un objeto JSON vacío. La confirmación en la ficha permite cancelar o eliminar. La revisión independiente señaló colisiones en claves importadas y cambios de selección mientras se lee el reloj. Se protegen el borrador y la selección. La traza de Chromium detectó además escritura en el hilo anterior durante la apertura de la nota. La prueba retiene esa petición, verifica el bloqueo y comprueba la pregunta y la nota pendiente tras recargar.
- 2.2 y 3.2. Con proveedor simulado se probó la petición combinada de desenlace y mejora después de una respuesta desconocida. Las ventanas densas reservan sitio al instante y sus consecuencias en el contraste. Se mantiene la separación de fases. Falta valorar la respuesta del modelo real.
- En Linux x64, Node 22.23.4, código de producto y pruebas de navegador de `31397fe3a8f67e4158dd030087a0046687583f93`, pasaron typecheck, lint, npm test (346 web y 5 de repositorio), build y los 53 escenarios de Chromium sobre D1 temporal en 17587. El puerto habitual ya estaba ocupado. En la misma iteración pasaron 9 pruebas de entrega y 66 del puente con Python 3.12.11.
- En `fbfc267a0eca0eb248078aa5a510a5de17ca6282`, mismo entorno, pasaron los dos ensayos de experiments/desktop-replay con el servicio local. Para repetir la ficha tras compilar, ejecutar `node --experimental-transform-types experiments/desktop-replay/browser.mjs`. Chromium verificó la revisión manual, el borrado, vídeo sin conexión y un respaldo de cinco partidas sintéticas sin el texto eliminado. Una ejecución auxiliar con Miniflare directo se detuvo sin resultado. El ensayo reproducible usa SQLite.
- 5.1 y 5.2. Web compilada en el clon con las dos salidas verificadas. Se conserva el host Windows x64 del manifiesto de `e347f4e1d2da1d281e5fee0a4a681ea7ae8544cc` y Node x64 22.24.0. Pendiente el [ensayo en Windows](windows.md#correcciones-tras-el-ensayo-de-notas). La PR #95 sigue en borrador. El acceso automático y las capturas dependen de review-replays-with-coach.
