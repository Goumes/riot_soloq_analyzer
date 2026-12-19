# Design

## Context

En `487414f`, el alta de Riot crea un perfil sin partidas. `refresh.ts` explora hasta 1.000 identificadores, invierte el orden y añade reparaciones. `lab-app.tsx` reanuda trabajos pendientes al montar la vista. Ante un 428, `riot.ts` puede buscar una autorización por todo el historial. `matches.tsx` pagina localmente de 15 en 15.

## Goals / Non-Goals

Acotar el trabajo remoto por acción y preservar el historial ya almacenado. La paginación del historial local, los cálculos del Coach y la disponibilidad de datos de Riot son independientes. No se eliminan partidas para satisfacer los límites ni se añaden sondeos periódicos.

## Decisions

| Disparador | Descubrimiento | Trabajo máximo |
|---|---|---|
| Alta Riot confirmada | Una página reciente de 50 | 50 partidas |
| Apertura con cuenta activa autorizada | Una página reciente de 50 | 10 nuevas |
| Posible fin de partida con detección activa | Una página reciente de 10 y un único reintento si aún no hay novedades | 10 nuevas en total por señal agrupada |
| Actualizar o cargar anteriores | Una página de 50 o reutilizar IDs pendientes | 50 partidas por acción |
| Recuperar cronologías expresamente | Selección local del rol, autorización acotada al lote | 10 reparaciones |
| Ver más, filtrar, importar o cambiar de perfil | Local | Cero consultas de historial |

Una página de 50 permite detectar una sesión y advertir pendientes con una sola consulta de IDs. Diez limita el coste de detalles al abrir. Los límites son presupuestos iniciales de red en una política común del servicio y se prueban con contadores. Conservar el máximo de dos partidas por paso. Una partida puede requerir detalle y cronología. Pedir cronologías solo si el rol, la elegibilidad y la ausencia de evidencia válida lo justifican.

### Inicio y concurrencia

Mostrar los datos locales primero. Iniciar el alta una vez tras guardar la vinculación, sin duplicarla al seleccionar el perfil. Si falla, conservar la cuenta y ofrecer reintento. En aperturas posteriores, deduplicar por arranque y perfil inicial, incluso al remontar la interfaz. Respetar pausa, permisos y trabajo en curso. Sin historial previo ni referencia confirmada, usar el límite de diez en reapertura y ofrecer ampliar. Nunca reactivar por sí solo un trabajo antiguo. Gestionar carreras con la revisión de ingesta y la exclusión de trabajos existentes. El cambio de perfil detiene el avance de nuevos pasos del anterior.

Al publicar, identificar el perfil, las partidas realmente incorporadas y la cobertura confirmada. La interfaz actualiza el historial sin perder la selección. [Entrenamiento personalizado](../personalize-training-loop/tasks.md) usa ese resultado para calcular el progreso y preparar la revisión editable. La prueba de sincronización termina en el historial actualizado y se puede ejecutar sin el nuevo modelo de ejercicios.

### Detección opcional en Windows

Ofrecer «Actualizar al terminar una partida» por perfil, inicialmente desactivado. Explicar el alcance y distinguirlo de la comprobación al abrir. Escuchar solo mientras el perfil esté activo y la aplicación abierta. Cancelar la escucha y los reintentos al desactivar, cambiar de perfil o cerrar. Conservar «Actualizar» en todos los modos, sujeto a las pausas de Riot.

Evaluar en el host Tauri la [señal de terminación de procesos de Windows](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/krnlprov/win32-processstoptrace) filtrada al ejecutable de juego y sesión local, sin privilegios elevados. Enviar al servicio solo el aviso. Evitar inventarios de procesos, lectura de memoria, interacción con el juego, consultas periódicas y análisis en directo. La terminación puede ser un cierre inesperado o una partida de otra cola. Únicamente Match-V5 confirma novedades de Solo/Dúo para la cuenta autorizada. No atribuir una partida al aviso por mera proximidad temporal.

Agrupar avisos duplicados del mismo cierre y compartir cualquier comprobación reciente en curso para el perfil. Tras el aviso, comprobar una vez los diez IDs recientes. Si todavía no hay novedades, permitir un único reintento a los 60 segundos como mínimo, respetando la pausa compartida. Una actualización manual satisfactoria sustituye al reintento. Agotado el presupuesto, indicar que se puede actualizar manualmente. Nunca descargar partidas pendientes de lotes anteriores ni enviar mensajes al Coach. Publicar las novedades por la misma vía que en la apertura.

Antes de habilitar la opción, contrastar las [políticas de Riot](https://developer.riotgames.com/policies/general), la revisión del producto en el portal y la [documentación de League](https://developer.riotgames.com/docs/lol#league-client-api). La League Client API carece de soporte oficial para terceros y queda fuera de esta solución. Verificar en Windows con cuenta estándar el funcionamiento, coste en reposo y cancelación de la escucha. Si no se acredita la viabilidad o la conformidad, dejar disponible el flujo manual y documentar el bloqueo de la detección sin darla por terminada.

### Cobertura y huecos

Guardar por perfil, cuenta y cola los IDs vistos, la referencia reciente, los intervalos pendientes, el extremo antiguo y la última confirmación. Separar exploración de persistencia confirmada. Comparar la página con la referencia previa y excluir todo ID ya guardado o pendiente. Si falta la referencia en una página llena, conservar el hueco entre ambas zonas hasta enlazarlas. Una apertura posterior solo trae novedades posteriores a la última exploración. Un fallo de detalle sigue pendiente y nunca se interpreta como una partida guardada.

Distinguir «Actualizar» (cabecera), «Continuar» (hueco o trabajo interrumpido) y «Cargar anteriores» (extremo antiguo). Conservar el ancla por identificador además del desplazamiento. Al continuar, validar el solapamiento esperado con la última partida de la página previa y deduplicar. Si se desplazó por nuevas partidas, reajustar el cursor con los IDs observados o pedir volver a anclar con la siguiente acción. No declarar completo un intervalo sin continuidad. Respetar el límite actual de 1.000 posiciones del servicio y distinguirlo de una página final corta. Las copias dispersas no prueban continuidad.

### Autorización y recuperación

Acotar también la renovación tras 428 al conjunto autorizado para esa acción. Si la página no acredita la relación, dejar pendiente el dato y ofrecer recuperación manual sin recorrer el resto. Mantener el contrato de identidad, las pausas de 429 y los reintentos limitados. No consultar rango en una apertura sin novedades. La captura de rango mantiene su operación explícita e independencia ante fallos.

## Risks / Trade-offs

- Una muestra parcial se interpreta como historial completo → mostrar cobertura y huecos también con filtros sin resultados. Limitar los resúmenes a partidas guardadas.
- Un trabajo antiguo supera el presupuesto → conservar el cursor y dividir solo lo pendiente en lotes manuales sin bloquear la comprobación reciente.
- La respuesta llega con otro perfil activo → validar perfil y trabajo antes de actualizar la vista. Evitar dobles publicaciones ante reintentos.

## Migration Plan

Añadir estado versionado de cobertura y límites a los trabajos. Al leer el formato anterior, conservar resultados confirmados y separar la cola pendiente antes de permitir su ejecución. Probar actualización y reintento con una copia sintética y un trabajo de 600 partidas. Ante regresión suspender la ejecución automática y conservar el último estado legible para recuperación manual.
