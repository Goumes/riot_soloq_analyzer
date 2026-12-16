## Context

El backend aplica objetivos con control concurrente y puede recuperar sugerencias guardadas. El modelo recibe pautas de lenguaje e interpretación y referencias a los datos autorizados. Hay dos efectos independientes en ciertas operaciones que reciben un objetivo y un título.

## Decisions

- Consolidar la aplicación de propuestas bajo una confirmación registrada por el servidor, ligada al perfil y la propuesta mostrada. Una solicitud en lenguaje natural puede preparar el cambio para revisión e indicar por qué es pertinente.
- Las herramientas preparan propuestas inmutables de objetivo, plan, revisión, título o seguimiento. La decisión del jugador comprueba el origen de la interfaz, el perfil, la versión y el estado pendiente. El guardado contrasta en la misma transacción los datos del plan y las fuentes de una lectura. El rechazo no altera el entrenamiento.
- Los respaldos conservan las propuestas antiguas sin identificador de contexto. Se pueden consultar y rechazar. Para aplicar una de ellas el Coach debe preparar una propuesta nueva en el entrenamiento activo.
- Cada confirmación decide una propuesta. Dos objetivos que se resolverían en un mismo registro se rechazan al preparar el plan. La edición manual del perfil compara el contexto que leyó antes de guardarlo para preservar un plan confirmado en paralelo.
- Validar todas las entradas antes de escribir. Agrupar los efectos que se presentan como una sola acción y comprobar los reintentos, cancelaciones y carreras respecto a ediciones manuales. Probar títulos y revisiones combinados con conflictos.
- Construir un conjunto versionado de diálogos y datos sintéticos que cubra perfiles sin datos, comparaciones con baja cobertura, interpretaciones contradictorias y notas con declaraciones del jugador. Verificar procedencia y consistencia cuantitativa de forma determinista. Aplicar una rúbrica revisable para evaluar claridad, utilidad y límites de la interpretación.

## Risks / Trade-offs

El modelo puede proponer ejercicios distintos con la misma evidencia. Registrar versión de reglas, fixtures, modelo y criterios facilita repetir la evaluación y comparar la calidad observada. El flujo de consentimiento añade un paso cuando se modifica el plan y reutiliza la interacción de propuestas existente.
