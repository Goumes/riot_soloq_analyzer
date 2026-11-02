# Auditoría de experiencia de SoloQ Lab

Esta revisión analiza las seis secciones, el detalle de partida, la selección de cuentas y los recorridos de entrenamiento en escritorio y móvil. Se ha trabajado sobre una instalación temporal con datos sintéticos; la base y las credenciales de la instalación existente se conservan.

## Hallazgos y prioridades

| Prioridad | Problema observado | Decisión aplicada |
| --- | --- | --- |
| Alta | Evolución imponía cinco métricas y supervivencia tardía a cualquier jugador. | Obtener el foco del rol y los objetivos activos, respetar los indicadores guardados y permitir configurarlos desde el plan. |
| Alta | Una cronología presente se presentaba como comprobada. Las diferencias podían mostrarse con bloques incompletos. | Distinguir presencia y coherencia de eventos; excluir datos no fiables y limitar las comparaciones a muestras con cobertura suficiente. |
| Alta | Partidas jugadas y ejercicio cumplido quedaban demasiado próximos visualmente. Varias notas podían duplicar una declaración. | Separar actividad, reflexiones y declaraciones por partida. Una victoria o un bloque completo no acredita aprendizaje. |
| Alta | Cambiar de rol podía arrastrar selecciones de partidas y objetivos del coach. | Resolver las selecciones contra el entrenamiento actual y conservar los objetivos anteriores como historial consultable. |
| Alta | Revisar un objetivo sólo llevaba a una pantalla genérica. | Preparar el contexto concreto del coach sin enviar ni borrar borradores; abrir una reflexión con su partida y objetivo seleccionados. |
| Alta | El detalle de partida no encerraba el foco y la navegación reemplazaba el historial. | Compartir la gestión de foco entre diálogos y menú móvil; añadir navegación real con Atrás/Adelante y enlaces a partidas y revisión. |
| Alta | La llegada de la carga inicial podía cerrar un menú móvil recién abierto. | Restaurar la dirección antes de cargar los datos, sin sobrescribir después la interacción del jugador. |
| Alta | Todos los archivos podían fallar al importar y aun así terminar con un aviso de éxito. | Informar del resultado por archivo y distinguir éxito, importación parcial y error. Impedir una segunda importación mientras está ocupada. |
| Media | Inicio priorizaba una gran ilustración, mensajes motivacionales y una meta de rango duplicada. El gráfico era siempre de farmeo. | Dar prioridad al siguiente ejercicio o revisión y adaptar el gráfico al objetivo; el rango sólo aparece si está configurado. |
| Media | Algunas preferencias antiguas dejaban filtros vacíos o selecciones invisibles. | Resolver filtros obsoletos sin mezclar roles ni perder las preferencias de otras cuentas. |
| Media | El plan no permitía elegir indicadores y suponía cinco partidas o una fecha actual al editar datos incompletos. | Editar habilidad e indicadores, conservar criterios desconocidos del coach y mostrar explícitamente la falta de fecha u horizonte. |
| Media | Tipografía secundaria muy pequeña, contrastes débiles y controles móviles pequeños. | Subir legibilidad y tamaños útiles, reforzar el foco y usar tipografías del sistema sin descargar fuentes externas. |
| Media | Una clave guardada se describía como una conexión comprobada. | Distinguir configuración de la prueba de conexión; conservar la acción real de comprobación. |

## Personalización y lectura de la evolución

La jerarquía responde a tres preguntas: en qué estás trabajando, qué muestran las partidas y qué puedes hacer a continuación. Los indicadores secundarios, los valores por partida y las explicaciones de cálculo se pueden desplegar sin llenar la pantalla inicial de tarjetas. Un solo dato no se dibuja como tendencia. Si todos los valores disponibles son iguales, se ofrece primero un resumen y el gráfico queda disponible al desplegarlo.

El catálogo incluye datos de economía, bajas, daño, visión, fase de líneas y supervivencia. Los indicadores elegidos expresamente en el objetivo tienen prioridad, incluida una selección vacía. Los objetivos antiguos sin esa configuración pueden recibir indicadores relacionados con su habilidad o texto; se indica que son sugerencias y pueden modificarse. No se usan identificadores de objetivos, nombres de cuentas ni umbrales específicos de un jugador para construir la interfaz.

La puntuación de visión, los guardianes colocados o eliminados y las compras de control se obtienen de los datos ya normalizados de Riot. No requieren consultas adicionales de detalle por cada gráfico. Las partidas anteriores siguen siendo legibles: sus campos originales y los contadores comprobados permiten interpretar la cobertura sin migrar ni reescribir sus archivos.

Las comparaciones utilizan dos bloques distintos de 5, 10 o 20 partidas. Para un objetivo con fecha de activación, el bloque reciente sólo incluye partidas posteriores a esa fecha; el historial anterior puede servir de referencia, nunca de práctica nueva. Si falta la fecha, no se presenta una conclusión de cambio del objetivo. Para mostrar una diferencia se requieren ambos bloques completos, al menos cinco observaciones válidas por bloque y cobertura del 80 %. Las tasas por fase requieren además diez minutos de esa fase por bloque; se ponderan por el tiempo real disponible, incluido el de reaparición. No se promedian tasas de partidas con distintas duraciones. Los datos ausentes y las partidas que no alcanzan una fase no se convierten en ceros. Las mediciones de línea alejadas más de quince segundos se excluyen. Los cambios de campeón o parche se explican como una limitación de la comparación.

El progreso de práctica cuenta partidas desde la activación del objetivo y distingue las notas vinculadas de las declaraciones de aplicación. Cada partida cuenta una sola vez; una declaración posterior puede corregir otra y una nota sin evaluar no borra una declaración explícita. Si falta la fecha de inicio, la interfaz no fabrica un bloque. Los filtros del gráfico no alteran el bloque guardado del objetivo.

## Arquitectura y continuidad

- `web/lib/domain/training-metrics.ts` contiene el catálogo, las condiciones de lectura y la relación con las habilidades.
- `web/lib/domain/evolution.ts` resuelve el entrenamiento, los grupos comparables y las evidencias de práctica sin depender de React ni de la API.
- `web/lib/domain/navigation.ts` conserva el contexto de pantalla, partida, pestaña y objetivo en una dirección local validada.
- `web/lib/client/dialog-focus.ts` comparte la gestión de foco y bloqueo de desplazamiento entre los diálogos existentes.
- `CoachReviewAction` prepara contexto y pregunta mediante el almacén de preferencias de la cuenta. No ejecuta inferencias ni sustituye una pregunta pendiente.
- `EvolutionEvidence` presenta los indicadores y sus fuentes; la selección del entrenamiento y los cálculos permanecen en el dominio.
- La base SQL y los objetos existentes siguen siendo las fuentes de verdad. Las nuevas preferencias y campos opcionales se conservan en exportación/restauración, con compatibilidad con las copias anteriores. No se añaden dependencias ni tablas.

## Validación y límites

Las pruebas verifican entrenamientos de supervivencia y visión en cuentas diferentes, cambio de habilidad y rol, preferencias independientes, indicadores sin datos, grupos insuficientes, exposición temporal, notas duplicadas, navegación, teclado, estado vacío e importación fallida. Se revisan también las pantallas y los recorridos existentes en escritorio y móvil. Los resultados finales se consignan en la entrega de la versión.

La comprobación de navegador incluye 26 recorridos, cinco de ellos nuevos para esta revisión; las pruebas de lógica de la web incluyen 134 casos. La revisión visual de las seis secciones, tanto a 1440 como a 390 píxeles de ancho, no detectó errores de ejecución ni desbordamiento horizontal. Las pruebas de escritorio existentes conservan la cobertura de actualización, conexión con ChatGPT, aislamiento de cuentas y disponibilidad de repeticiones. El proceso de publicación de Windows comprueba además instalación, apertura y reinstalación conservando datos antes de publicar el instalador.

El producto no puede verificar automáticamente posicionamiento, intención, utilidad de la visión o control de oleadas con estas estadísticas. Sus indicadores son contexto para una reflexión o una repetición, no puntuaciones inventadas de esas habilidades. Tampoco se presenta una variación descriptiva como prueba de que un ejercicio haya causado una mejora. Las hipótesis del historial se mantienen como hipótesis por comprobar.

Las declaraciones de aplicación proceden del jugador y no constituyen una validación automática del vídeo. El gráfico tiene una alternativa de valores y partidas operable con teclado; la auditoría no equivale a una certificación formal de accesibilidad ni sustituye pruebas con lectores de pantalla y usuarios reales. La disponibilidad de repeticiones y de ChatGPT sigue dependiendo de sus servicios y límites; sus flujos existentes se conservan.
