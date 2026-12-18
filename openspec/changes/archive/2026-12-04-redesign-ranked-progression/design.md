## Context

League-V4 devuelve posiciones y LP en el momento de la consulta. El historial conserva instantáneas con su origen declarado y registros de respaldos heredados con una cola explícita. Los archivos exportados conservan el marcador de League-V4 cuando ya estaba presente en la observación. [Auditoría de analítica](../../../../docs/audit/analytics.md)

## Decisions

- Leer la procedencia declarada en cada observación. Un registro heredado con fecha y cola válidas puede aportar una posición. Si coincide en fecha, cola y posición con un registro de League-V4, se conserva la procedencia declarada por League-V4. Un conflicto conserva el estado de rango sin confirmar y muestra las procedencias de los registros contradictorios.
- Derivar los tramos sin continuidad de las mismas observaciones filtradas que se dibujan. Cada tramo usa el par de instantes adyacentes y el motivo ya calculado por el dominio. El primer punto de una selección delimita la cobertura visible.
- Marcar los tramos en el gráfico y mostrar los mismos extremos y motivos en un desplegable. Usar símbolos distintos según la procedencia y mostrar el texto del origen al elegir un punto con ratón o teclado.
- La resolución es una posición y sus LP por fecha observada. Las reglas existentes de comparación y reinicios se aplican por cola. La ausencia de una posición comprobable se conserva como dato ausente. Cero LP es un valor observado válido. La comparación entre divisiones expresa un cambio de posición.
