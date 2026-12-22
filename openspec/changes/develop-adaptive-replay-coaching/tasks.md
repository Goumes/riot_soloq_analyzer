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
