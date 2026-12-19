# Design

## Context

El jugador puede guardar objetivos y revisar métricas. Falta una evaluación reproducible que muestre si una prioridad sigue siendo pertinente después de varias sesiones comparables.

## Goals / Non-Goals

La entrega se limita a los recorridos y requisitos de esta propuesta. Se conservan los contratos vigentes y el núcleo TypeScript acordado en el ADR 0002.

## Decisions

El 19 de diciembre de 2026 el responsable eligió «Muertes por partida» (`deaths`, sentido descendente). El umbral práctico es reducir al menos una muerte por partida de media en cada uno de dos bloques posteriores de diez partidas frente al mismo bloque inicial de diez. Con cobertura completa equivale a diez muertes menos en cada bloque. Conservar la precisión de las medias. Un descenso de 0,5 es observable y queda por debajo del umbral. Un bloque no puede compensar al otro.

Registrar unidad, exposición, dirección, umbral acordado con el jugador y versión antes de abrir resultados. Compartir la evaluación entre las tres vistas y conservar la referencia histórica tras corregir una fuente. Usar línea base fija y dos ventanas posteriores disjuntas; documentar efecto de parches, campeón, dependencia entre sesiones y regresión a la media. Reutilizar el intervalo de farmeo solo cuando su protocolo y supuestos apliquen.

## Risks / Trade-offs

Calificar cambio sostenido únicamente cuando ambas ventanas respaldan el umbral práctico bajo el protocolo aplicable. Usar la confirmación de `redesign-ai-coaching` para mutaciones. El Coach cita revisiones con versión y evita repetir ejercicios sin una razón observable.

## Protocolo inicial de supervivencia v1

Se activa por confirmación en Plan para un objetivo de supervivencia o con el indicador de muertes. El servidor fija fecha, rol del perfil, campeón si se especificó y las últimas diez partidas válidas de SoloQ 420. Solo cuentan partidas de la población fijada, con fecha, duración positiva y elegibilidad del análisis. La cola desconocida se excluye de este protocolo. Se conserva la referencia original con identificadores y versiones. Los inicios posteriores a la confirmación se ordenan por fecha y luego identificador. Se toman los primeros diez y los diez siguientes. Una partida sin recuento válido ocupa su lugar y reduce la cobertura. Nunca se rellena con otra más favorable.

La media usa el total de muertes del marcador dividido por las partidas con recuento válido. Se exige cobertura 10/10 en cada bloque para calificar la magnitud. La separación de cuatro horas entre inicios delimita sesiones observadas. Se requieren varias sesiones por bloque y ninguna compartida entre bloques para describir un patrón repetido. Esta precaución descriptiva no prueba independencia. Se informa de mezcla de campeones y parches, regresión a la media y ausencia de intervalo validado para esta media. El intervalo de medianas de farmeo no se aplica.

Cada revisión guardada conserva fecha, ejercicio, fuentes, cobertura y exclusiones dentro del objetivo del perfil. Las correcciones generan una lectura nueva sin sobrescribir las revisiones anteriores. Mantener o ajustar inicia dos bloques nuevos tras la confirmación sin sustituir la referencia. Cerrar conserva el historial. La confirmación vincula perfil, objetivo y versión de fuentes. La declaración de práctica sigue procediendo de las notas del jugador.
