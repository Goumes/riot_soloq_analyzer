## Context

El arranque, las copias y algunas reimportaciones escalan con el historial. D1 y Workers tienen presupuestos de almacenamiento y ejecución. El benchmark del motor permite distinguir su coste de red, serialización, almacenamiento y render de interfaz.

## Goals

Medir bajo una carga conocida antes de optimizar, mantener equivalencia funcional y automatizar la detección de regresiones materiales.

## Decisions

- Versionar cargas sintéticas con tamaños típicos y grandes, entorno, comandos, ejecuciones en frío y caliente, y distribución de latencias. Registrar tiempo, memoria o tamaño de respuesta y consultas cuando sean atribuibles.
- Derivar presupuestos de la línea base y los límites externos. Priorizar el cuello de botella medido. Comparar el mismo caso antes y después. Incluir historia, evidencia, rango y restauración en las comprobaciones pertinentes.
- Añadir a CI comprobaciones estables como conteos o tamaño y registrar tiempos en entornos controlados. Elegir tolerancias a partir de la variabilidad observada.

## Risks / Trade-offs

Las mediciones de CI pueden cambiar con el ejecutor. Usar presupuestos comparables y distinguir una regresión del ruido con repeticiones. Evitar que diagnósticos o fixtures registren datos personales.
