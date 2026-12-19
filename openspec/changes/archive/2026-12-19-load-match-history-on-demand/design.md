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
| Regreso tras al menos un minuto con la opción activa | Una página reciente de 10 y un único reintento si aún no hay novedades | 10 nuevas en total por regreso |
| Actualizar o cargar anteriores | Una página de 50 o reutilizar IDs pendientes | 50 partidas por acción |
| Recuperar cronologías expresamente | Selección local del rol, autorización acotada al lote | 10 reparaciones |
| Ver más, filtrar, importar o cambiar de perfil | Local | Cero consultas de historial |

Una página de 50 permite detectar una sesión y advertir pendientes con una sola consulta de IDs. Diez limita el coste de detalles al abrir. Los límites son presupuestos iniciales de red en una política común del servicio y se prueban con contadores. Conservar el máximo de dos partidas por paso. Una partida puede requerir detalle y cronología. Pedir cronologías solo si el rol, la elegibilidad y la ausencia de evidencia válida lo justifican.

### Inicio y concurrencia

Mostrar los datos locales primero. Iniciar el alta una vez tras guardar la vinculación, sin duplicarla al seleccionar el perfil. Si falla, conservar la cuenta y ofrecer reintento. En aperturas posteriores, deduplicar por arranque y perfil inicial, incluso al remontar la interfaz. Respetar pausa, permisos y trabajo en curso. Sin historial previo ni referencia confirmada, usar el límite de diez en reapertura y ofrecer ampliar. Nunca reactivar por sí solo un trabajo antiguo. Gestionar carreras con la revisión de ingesta y la exclusión de trabajos existentes. El cambio de perfil detiene el avance de nuevos pasos del anterior.

Al publicar, identificar el perfil, las partidas realmente incorporadas y la cobertura confirmada. La interfaz actualiza el historial sin perder la selección. [Entrenamiento personalizado](../../personalize-training-loop/tasks.md) usa ese resultado para calcular el progreso y preparar la revisión editable. La prueba de sincronización termina en el historial actualizado y se puede ejecutar sin el nuevo modelo de ejercicios.

### Comprobación opcional al volver

El responsable confirmó el 19 de diciembre de 2026 que quiere actualizar el historial al volver a SoloQ Lab. El [ensayo de Windows](verification.md) descartó la suscripción WMI en su equipo. Se retira el detector de procesos. La preferencia empieza desactivada por perfil y es independiente del arranque y del botón manual. Una preferencia antigua de detección no concede consentimiento para el flujo nuevo.

Escuchar únicamente blur, focus y cambios de visibilidad de la propia ventana en React y WebView2. El primer abandono inicia la ausencia. Solo se vuelve cuando el documento está visible y enfocado. Agrupar notificaciones repetidas, ignorar el foco inicial y ausencias menores de 60 segundos. No hay sondeo, consulta al cliente de League ni acceso a procesos. La vuelta no demuestra que se haya jugado.

Comprobar hasta diez IDs recientes por regreso del perfil autorizado. Evitar duplicar una actualización concurrente. Si no hay novedades o Riot pide una pausa durante el descubrimiento, admitir un único reintento tras al menos 60 segundos y la pausa compartida. Cancelarlo al salir de la ventana, desactivar, cambiar de perfil, cerrar o actualizar satisfactoriamente a mano. Si la pausa ocurre durante la descarga de detalles o cronologías, conservar las altas y dejar el resto para Continuar. No descargar pendientes anteriores, consultar rango ni iniciar turnos del Coach. Conservar el acceso manual y publicar las incorporaciones por la misma vía que en la apertura.

El cambio reutiliza la consulta de historial Match-V5 ya prevista para el producto privado. La [política de Riot](https://developer.riotgames.com/policies/general) exige mantener al día la ficha y someter las novedades a revisión. Documentar el disparador real para la revisión de producto antes de distribuir la versión. No atribuir a Riot una aprobación específica sin evidencia.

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
