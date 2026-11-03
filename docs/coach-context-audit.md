# Contexto y consumo del coach

Auditoría del 2 de noviembre de 2026. Modelo conservado: `gpt-6.1-sol`, esfuerzo `high`. [Mediciones completas](coach-context-measurements.json), con datos sintéticos y sin exportaciones personales.

Estas mediciones corresponden a v1.5.0. La siguiente iteración añade títulos y definiciones de Evolución dentro de la conversación normal; su contrato, actualización y límites se describen en [Conversaciones y evolución del entrenamiento](dynamic-coaching-workspace.md). No inicia inferencia al visitar la página.

## Diagnóstico y recorrido

`coach-chat.tsx` envía pregunta, selección e identificador de petición mediante el cliente de coaching. `chat-api.ts` valida la solicitud y resuelve el repositorio de la cuenta. `sendChatMessage` reconcilia turnos, deduplica peticiones, construye el contexto y guarda en D1/R2 el turno y su instantánea antes de invocar `HttpCoachBridge`. El servicio Python abre un hilo efímero de Codex y un turno con Sol High; las herramientas vuelven al endpoint privado, que comprueba cuenta y turno activo. La respuesta se persiste por streaming, callback terminal o recuperación del diario. Sondeo de estado, cuota y recuperación no generan inferencia. No se reenvía automáticamente una pregunta tras desconexión.

Antes, `contextSnapshot` reutilizaba el paquete completo de exportación: diez partidas con campos importados redundantes, evidencia, perfil completo, catálogo de entrenamiento, sesiones y comparaciones incluso para consultas generales. Añadía dieciséis mensajes y fragmentos de tres chats distintos sin filtrar relevancia. `get_coaching_context` repetía ese paquete e instrucciones; `get_match` devolvía la cronología completa y todas sus citas. Python duplicaba las mismas instrucciones en las capas base y desarrollador. Cada turno empezaba de nuevo con todo lo anterior.

Además, sólo se conservaba `tokenUsage.last`. En la prueba de guardar un plan, eso mostraba 87.631 tokens de entrada cuando el total real de las cuatro solicitudes era 330.465. La referencia anterior se reconstruyó con los eventos `tokenUsage.total` capturados **antes de cambiar el comportamiento**. No se utilizó el descenso porcentual de Plus para calcular tokens ni se atribuyeron consumos de otros clientes.

## Cambios

- `coach-context.ts` construye un contexto según intención mediante reglas deterministas. Estrategia general recibe perfil; análisis recibe la partida pertinente y evidencia seleccionada; seguimiento recibe objetivos, declaraciones sobre práctica y comparaciones calculadas en código. El clasificador es una pista para precargar datos, nunca un bloqueo de herramientas.
- Proyecciones explícitas impiden reenviar campos crudos de Riot en cada resumen. Un índice paginado permite descubrir partidas; el detalle original sigue disponible por campo y páginas. Las jugadas se amplían por evento, minuto o páginas, conservando calidad, tiempos e identificadores resolubles.
- Seis mensajes recientes y hasta seis extractos de decisiones anteriores reemplazan la ventana grande. Son citas con autor e identificador, **no resúmenes generados ni hechos verificados**. La memoria permanece en los mensajes canónicos de D1, incluidos en las copias y aislados por cuenta. `get_conversation_memory` busca y recupera originales completos; los chats ajenos sólo se precargan ante referencias a conversaciones previas. No hay llamadas adicionales para resumir o clasificar.
- Un seguimiento conserva su partida aunque llegue otra nueva; pedir explícitamente la última cambia de partida. Las notas, objetivos y entrenamiento se leen de nuevo. Los objetivos archivados y las revisiones se recuperan por secciones. La exportación manual mantiene su información completa.
- Las pautas compartidas de lenguaje y planes pasan una sola vez como instrucciones de desarrollador. Desaparecen fechas e identificadores variables del prefijo. Los resultados de herramientas se serializan sin espacios innecesarios. Se mantienen autorización, guardado transaccional, referencias legibles, controles de muestras y aislamiento.
- Cada resultado conserva contadores acumulados del turno, caché, longitudes, número y tamaño de consultas, tiempo total y primer texto. Errores, cancelaciones y recuperación conservan los contadores disponibles. La telemetría no añade prompts, argumentos ni credenciales a registros; las instantáneas privadas existentes conservan contexto e instrucciones para auditoría. Si un proveedor antiguo sólo informa `last`, se etiqueta expresamente ese alcance.

## Medición real e iteraciones

Misma cuenta/modelo/esfuerzo, cuarenta copias sintéticas del fixture de Match-V5, un objetivo inicial y tres mensajes consecutivos. Almacenamiento y runtime independientes por ejecución. Las copias prueban volumen y funcionamiento; no demuestran evolución de un jugador.

| Turno                      | Entrada antes → después | Salida antes → después | Consultas a datos antes → después | Tiempo antes → después |
| -------------------------- | ----------------------: | ---------------------: | --------------------------------: | ---------------------: |
| Analizar última partida    |         69.835 → 12.737 |              748 → 753 |                             0 → 0 |          23,5 → 24,7 s |
| Explicar la persecución    |          70.312 → 8.987 |              640 → 359 |                             0 → 0 |          23,5 → 15,7 s |
| Crear y guardar nuevo plan |        330.465 → 19.488 |            1.244 → 544 |                             3 → 1 |          34,8 → 16,2 s |
| **Total**                  |    **470.612 → 41.212** |      **2.632 → 1.656** |                         **3 → 1** |      **81,8 → 56,6 s** |

Son **contadores reales del proveedor**, incluida la salida de razonamiento. Reducción de entrada: **91,2 %**. Se mantuvieron tres turnos de aplicación; se observaron seis solicitudes con informe de uso antes y cuatro después. Eso no cuenta reintentos internos de transporte que el proveedor no informa. La primera iteración consumió 50.581 tokens de entrada; evitar repetir evidencia y preparar indicadores en código lo redujo después a 41.212. Una última revisión retiró un resumen estadístico duplicado de las consultas de progreso: 15625 → 13421 caracteres de contexto, con los mismos datos conservados en `comparison.current` y sin otra llamada al modelo.

Los tokens de entrada en caché pasaron de 243.200 a 9.472: hay mucho menos contexto que repetir. La entrada sin caché pasó de 227.412 a 31.740. El porcentaje de aciertos por sí solo no mide ahorro. Los dos primeros turnos no informaron aciertos en ninguna ejecución. Las opciones de caché explícita de Responses no están expuestas por este transporte de Codex; no se inventaron parámetros ni se cambió a facturación por API. Se conserva el prefijo estable y se observa la caché nativa disponible. [OpenAI Docs: caché](https://developers.openai.com/api/docs/guides/prompt-caching), [protocolo App Server](https://developers.openai.com/codex/app-server/).

Una sola comparación no establece una mejora estadística de latencia: el primer análisis tardó algo más. No permite prometer un porcentaje de ahorro de cuota Plus ni un coste monetario concreto.

## Escenarios y reproducción

El benchmark local mide caracteres reales de instrucciones/datos/historial y herramientas. Su aproximación `ceil(caracteres/4)` está identificada como **estimación**; excluye instrucciones base y esquemas añadidos por Codex. No sustituye los contadores anteriores. Con tres chats previos y cuarenta partidas, el contexto de una consulta general bajó de 207.583 a 5.298 caracteres y el análisis de una partida de 207.547 a 21.185. El seguimiento de objetivos pasó de 207.547 a 9.397. Con ocho y treinta y dos intercambios, la memoria nueva se mantiene alrededor de 13.560 caracteres y permite recuperar los originales.

Para mantenimiento, sin inferencia:

```sh
node --experimental-transform-types web/scripts/benchmark-coach.mjs /tmp/context-after.json
```

`SOLOQ_AUDIT_ROOT` permite ejecutar ese mismo benchmark contra una copia del commit anterior con el mismo fixture. La medición base incluida usa `dab266e3f290f832efc190815cc85c59fe28c419`. Para la evaluación real opcional, con sesión de ChatGPT disponible y entorno Python de desarrollo:

```sh
node --experimental-transform-types scripts/evaluate-coach.mjs --live /tmp/coach-evaluation.json
```

Este segundo comando consume cuota y usa exclusivamente bases y runtime temporales. El usuario de la aplicación instalada no necesita comandos. Las respuestas reales comparadas conservaron hechos y referencias válidos, distinguieron explicación del jugador de causalidad y guardaron el plan nuevo archivando el anterior. La revisión semántica de esas tres conversaciones fue manual; los demás escenarios se validan mediante pruebas de contexto y persistencia, sin afirmar que sean evaluaciones completas del modelo.

Las regresiones cubren: cuenta nueva, historial amplio, cambios de tema, detalles y páginas de eventos, grupos históricos disjuntos, práctica declarada frente a partidas jugadas, cambio de rol/objetivos, dos jugadores con planes distintos, decisiones fuera de la ventana reciente, recuperación completa de mensajes largos, notas actualizadas y cronologías ausentes. Las pruebas de navegador cubren además persistencia del chat, referencias, planes, cuentas, cuota, instalación y repeticiones. Validación: 150 pruebas web, 95 Python, 29 de runtime y 27 flujos de navegador, además de tipos, lint y compilación. Un flujo de navegador necesitó una repetición aislada por una carga de JavaScript interrumpida; pasó sin cambios funcionales.

## Límites y mejoras aplazadas

No se añadió caché persistente de datos mutables: las lecturas actuales evitan invalidaciones erróneas tras editar notas o cambiar entrenamiento. La construcción observada cuesta pocos milisegundos en el almacén sintético local; cachear ahora añade riesgo con poco beneficio medido. Una conversación efímera por turno evita acumular snapshots viejos y simplifica recuperación y aislamiento; reutilizar hilos exigiría gestionar diferencias, caducidad y compactación con nuevas pruebas.

La búsqueda de memoria sigue leyendo mensajes canónicos de la cuenta. Si aparecen miles de conversaciones, convendrá medir consultas e incorporar un índice textual; ahora no se justifica una base vectorial ni otro servicio. Tampoco se añadió resumen generativo, porque consume inferencia y puede convertir interpretaciones en recuerdos falsos. Faltan muestras reales más amplias para cuantificar calidad y latencia a largo plazo; la instrumentación permite recogerlas sin cambiar de modelo ni registrar secretos.
