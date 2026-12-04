## Context

El backend aplica objetivos con control concurrente y puede recuperar sugerencias guardadas. El modelo recibe pautas de lenguaje e interpretación y referencias a los datos autorizados. Hay dos efectos independientes en ciertas operaciones que reciben un objetivo y un título.

## Decisions

- Consolidar la aplicación de propuestas bajo una confirmación registrada por el servidor, ligada al perfil y la propuesta mostrada. Una solicitud en lenguaje natural puede preparar el cambio para revisión e indicar por qué es pertinente.
- Validar todas las entradas antes de escribir. Agrupar los efectos que se presentan como una sola acción y comprobar los reintentos, cancelaciones y carreras respecto a ediciones manuales. Probar títulos y revisiones combinados con conflictos.
- Construir un conjunto versionado de diálogos y datos sintéticos que cubra perfiles sin datos, comparaciones con baja cobertura, interpretaciones contradictorias y notas con declaraciones del jugador. Verificar procedencia y consistencia cuantitativa de forma determinista. Aplicar una rúbrica revisable para evaluar claridad, utilidad y límites de la interpretación.

## Risks / Trade-offs

El modelo puede proponer ejercicios distintos con la misma evidencia. Registrar versión de reglas, fixtures, modelo y criterios facilita repetir la evaluación y comparar la calidad observada. El flujo de consentimiento añade un paso cuando se modifica el plan y reutiliza la interacción de propuestas existente.
