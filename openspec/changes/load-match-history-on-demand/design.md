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
| Actualizar o cargar anteriores | Una página de 50 o reutilizar IDs pendientes | 50 partidas por acción |
| Recuperar cronologías expresamente | Selección local del rol, autorización acotada al lote | 10 reparaciones |
| Ver más, filtrar, importar o cambiar de perfil | Local | Cero consultas de historial |

Una página de 50 permite detectar una sesión y advertir pendientes con una sola consulta de IDs. Diez limita el coste de detalles al abrir. Los límites son presupuestos iniciales de red en una política común del servicio y se prueban con contadores. Conservar el máximo de dos partidas por paso. Una partida puede requerir detalle y cronología. Pedir cronologías solo si el rol, la elegibilidad y la ausencia de evidencia válida lo justifican.

### Inicio y concurrencia

Mostrar los datos locales primero. Iniciar el alta una vez tras guardar la vinculación, sin duplicarla al seleccionar el perfil. Si falla, conservar la cuenta y ofrecer reintento. En aperturas posteriores, deduplicar por arranque y perfil inicial, incluso al remontar la interfaz. Respetar pausa, permisos y trabajo en curso. Sin historial previo ni referencia confirmada, usar el límite de diez en reapertura y ofrecer ampliar. Nunca reactivar por sí solo un trabajo antiguo. Gestionar carreras con la revisión de ingesta y la exclusión de trabajos existentes. El cambio de perfil detiene el avance de nuevos pasos del anterior.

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
