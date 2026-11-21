# Conversaciones y evolución del entrenamiento

La rueda del chat quedaba atrapada por `overscroll-behavior: contain`, incluso al llegar a un extremo. Además, la combinación de flex y una altura sin límite superior permitía que el chat creciera con toda una conversación larga en escritorio, en lugar de desplazarla internamente. El título se copiaba del primer mensaje en el cliente. Evolución usaba los indicadores generales cuando un objetivo no tenía métricas directas, por lo que un ejercicio de decisiones parecía evaluarse con las mismas cifras que cualquier entrenamiento.

## Interfaz y persistencia

- El chat conserva su desplazamiento interno cuando hay contenido y permite continuar por la página al llegar a un extremo. Se usa el comportamiento nativo del navegador, sin interceptar rueda ni gestos.
- Las nuevas conversaciones empiezan con un nombre provisional. El coach propone un título durante una respuesta normal, sin una petición de IA aparte. Puede ajustarlo una vez más si el tema cambia después de al menos dos nuevos mensajes del jugador.
- Cada conversación tiene un botón de renombrado accesible por teclado. Los nombres manuales prevalecen sobre respuestas que estaban en curso. Una revisión numérica evita que un evento retrasado restaure el nombre anterior en pantalla.
- Las escrituras de inicio, proveedor y cierre modifican sólo sus propios campos en SQL. Una actualización automática exige el turno activo, el origen automático y la revisión esperada. Las conversaciones antiguas conservan su nombre; desde el diálogo se puede dejar que el coach lo proponga en la próxima respuesta.
- Los campos nuevos son opcionales y forman parte de los respaldos existentes. No se requiere migrar la base de datos ni regenerar conversaciones.

## Definiciones y valores separados

`training-review.ts` define un registro cerrado y validado con Zod. Cada objetivo puede conservar hasta tres secciones, ordenadas por relevancia, sin duplicar tipos:

| Sección     | Configuración del coach                                   | Presentación y datos controlados por la aplicación                                                                        |
| ----------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Indicadores | Hasta cuatro identificadores existentes y una explicación | Comparación y trayectoria existentes; cobertura, muestras, parches y denominadores comprobados                            |
| Reflexiones | Hasta tres preguntas sobre el ejercicio                   | Notas del jugador vinculadas al objetivo y a partidas de su periodo; declaración de aplicación separada de calidad        |
| Momentos    | Hasta dos fuentes de eventos existentes                   | Muertes, secuencias después de una ventaja y eventos de objetivos con cronología válida; enlaces a la partida y al minuto |

No se aceptan HTML, código, componentes libres, indicadores desconocidos ni valores numéricos propuestos por el modelo. Las métricas se calculan con el registro existente; los eventos sólo señalan momentos candidatos para investigar. No se infiere automáticamente que una muerte fuera evitable, una pelea mala o una decisión sin visión.

La definición está vinculada al ejercicio, rol, campeón, criterio y fecha de inicio. Si cambia el entrenamiento, la definición anterior deja de utilizarse. Mientras no haya una definición válida, se muestran preguntas derivadas del ejercicio y únicamente los indicadores que ya pertenecen al objetivo. Un objetivo sin medida directa no recibe un gráfico general como supuesto resultado de su habilidad.

La visión general permanece disponible con independencia del objetivo. Los filtros y la selección siguen aislados y guardados por cuenta. Una cuenta sin objetivos utiliza la visión general; una cuenta sin partidas recibe acciones para añadir datos. Los estados de cronología ausente, carga parcial y error tienen alternativas y reintento.

## Participación del coach y eficiencia

`save_training_plan` acepta la definición junto al nuevo plan y, opcionalmente, el título de la conversación. `update_coaching_workspace` configura vistas de objetivos activos y guarda lecturas o títulos sin cambiar ejercicios, fechas ni estados de los objetivos. Ambas herramientas se validan en Python y en el servidor de la aplicación. No ejecutan una petición de IA por su cuenta.

El contexto de entrenamiento/progreso incluye las definiciones, indicadores calculados, hasta tres extractos de reflexiones por objetivo y una versión de sus fuentes. Sólo se envían al tratar ese trabajo; los originales siguen accesibles mediante las herramientas ya existentes. Se conserva Sol en High y el aislamiento de cada turno del proveedor.

Visitar Evolución, cambiar filtros, renombrar o importar partidas no inicia inferencia. Los valores y notas se actualizan con los datos convencionales. Si la definición necesita momentos, el servidor lee hasta cinco partidas de práctica y devuelve hasta seis momentos con sus referencias. La respuesta distingue cronologías sin cobertura de errores parciales que se pueden reintentar.

## De la muestra al Coach

La línea base reúne partidas iniciadas hasta la fecha de activación incluida. El bloque reciente reúne partidas iniciadas después. Ambos respetan el rol, el campeón y el parche seleccionados. Un objetivo anterior sin fecha mantiene su revisión cualitativa y necesita una fecha para comparar bloques. En la vista general se comparan dos ventanas consecutivas. Cada bloque debe alcanzar el tamaño elegido y reunir al menos cinco observaciones válidas y un 80 % de cobertura para el indicador. Las tasas por fase requieren diez minutos de exposición por bloque. Se indica si la mezcla de campeones o parches es distinta entre muestras.

| Indicador | Cálculo y fuente |
| --- | --- |
| Riesgo desde el minuto 20 | Suma de muertes propias registradas a partir de 20:00, multiplicada por 600 y dividida entre los segundos acumulados desde ese minuto. Se excluyen partidas cortas o sin cronología reconciliada. El resumen público indica la exposición de cada bloque. |
| Muertes desde el minuto 20 | Recuento por partida basado en la misma cronología, agregado por media o mediana. La duración restante puede afectar la comparación. |
| Visión y economía | Guardianes y puntuación de visión proceden del marcador de Riot. Las diferencias de oro, CS y XP a 10 o 14 minutos comparan al participante con su rival de rol dentro de un margen de 15 segundos. Son indicadores parciales de cada habilidad. |
| Elección de peleas | Eventos de objetivos, muertes y cambios cerca de una ventaja sirven para elegir jugadas. La reflexión comprueba qué información, recursos y aliados tenía el jugador. |

La importación verifica el participante, la cola y la fecha de cada partida. Las métricas temporales usan cronologías que coinciden con la partida y permiten reconciliar las muertes del jugador con el marcador. Los datos históricos de cola desconocida se conservan con esa salvedad. Las colas conocidas distintas de Solo/Dúo quedan disponibles en Partidas y fuera de las muestras de entrenamiento.

Al pulsar «Explicar estas dos partidas con el coach», el chat recibe el objetivo, los filtros efectivos, los identificadores medidos de ambos bloques y dos partidas de ejemplo. El servidor recompone la comparación para la cuenta activa y devuelve un error recuperable cuando la selección ha cambiado. «Ver contexto» muestra los valores, tamaños de muestra, fechas, definición y fuente que recibe el Coach.

## Trayectoria de ranked

- [League-V4](https://developer.riotgames.com/apis#league-v4/GET_getLeagueEntriesByPUUID) devuelve posiciones actuales por PUUID y cola. La aplicación guarda cada observación válida con hora UTC al sincronizar partidas o al pulsar «Actualizar rango». Una respuesta válida vacía registra que Riot no mostró rango en las colas consultadas. Se conservan las observaciones antiguas y se incluyen en los respaldos de su cuenta.
- El resumen separa el último rango observado, el pico del periodo y el cambio entre observaciones comparables. Los ascensos y descensos se expresan como cambios de división. El gráfico de LP muestra los puntos de la división observada. Se interrumpe cuando falta rango, pasan más de 14 días, retroceden los contadores o se cruza un reinicio documentado.
- Se filtra por Solo/Dúo o Flex, por 30 o 90 días o todo el historial y por las temporadas de 2026 con datos identificables. El calendario contempla el [reinicio de enero](https://www.leagueoflegends.com/en-us/news/game-updates/patch-26-1-notes/), el [reinicio regional de Apex en abril](https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-9-notes/) y la [transición de julio](https://www.leagueoflegends.com/en-gb/news/game-updates/league-of-legends-patch-26-14-notes/). Las observaciones de fechas ambiguas siguen disponibles en todo el historial.
- Entre dos puntos se pueden abrir las partidas conocidas que terminaron en ese intervalo y pertenecen a la cola elegida. La sincronización de [Match-V5](https://developer.riotgames.com/apis#match-v5/GET_getMatch) trae Solo/Dúo. Flex muestra las partidas presentes en un respaldo importado. La posición visible sigue siendo contexto del entrenamiento. La fuente no ofrece MMR ni variaciones de LP por partida.

## Lecturas fechadas y límites

La lectura del coach se guarda aparte de la definición: resumen, acción recomendada, partidas de apoyo, fecha y versión de las fuentes. El servidor rechaza versiones antiguas y partidas ajenas al rol/campeón del objetivo. La versión se calcula de forma canónica con el ejercicio, los resúmenes relevantes, la huella del detalle original y sus notas; cambios de orden del JSON del resumen no la alteran. La huella del detalle reutiliza el almacenamiento existente por contenido: una cronología corregida invalida la lectura aunque sus estadísticas finales coincidan, sin volver a leer ni procesar cronologías para visitar la página.

Si aparecen partidas o notas nuevas, se corrigen datos o cambia el ejercicio, la lectura pasa a anterior y se pliega. Se puede abrir y consultar sus partidas, pero se invita a preparar otra revisión en el chat. La lectura corresponde al objetivo completo, no a un filtro temporal del gráfico. Los textos guardados usan el mismo sistema de nombres legibles del chat.

Una interpretación del LLM sigue siendo una interpretación: el contrato valida fuentes, tipos y vigencia, no demuestra por sí solo que su conclusión sea correcta. Para evaluar información disponible, recursos, estado de una oleada o intención hacen falta la explicación del jugador o la revisión de la jugada. El sistema no asigna una nota artificial a esas habilidades.

## Validación

Las pruebas cubren títulos y límites de regeneración, conflictos con renombrados, cierre de turnos, persistencia y respaldos; esquemas inválidos, códigos internos, fuentes antiguas y aislamiento de cuentas; indicadores diferentes por entrenamiento, notas, cronologías incompletas y cambios de ejercicio. En navegador se verifican rueda, renombrado y recarga, enlaces a minutos, vista general, cambios de cuenta, móvil y ausencia de peticiones de inferencia al visitar Evolución.

Además se ejecutaron dos conversaciones reales con datos sintéticos y almacenamiento temporal mediante `scripts/evaluate-coach.mjs --live --workspace`. El coach tituló el chat, guardó una lectura con fuentes y configuró reflexiones, momentos e indicadores. En la siguiente respuesta sustituyó el plan y guardó un ejercicio de decisiones con reflexiones y momentos, sin imponer métricas numéricas. No se modificaron datos personales ni partidas reales. Esta comprobación confirma la integración, no constituye una evaluación estadística del modelo.

## Pantalla principal y ventana instalada

El inicio recupera un banner con la ilustración del campeón, Riot ID, rol, nombre del entrenamiento, meta configurada y fecha de la última partida de ese rol. El campeón procede del principal configurado, del objetivo o del historial del rol; no se impone uno a todas las cuentas. La identidad permanece legible si la ilustración no está disponible. El acceso a editar el perfil lleva a Datos y conexiones; el selector de cuentas sigue en la navegación inferior.

La ventana instalada usa el marco oscuro nativo y conserva minimizar, maximizar y cerrar. Se retira la barra de menús «SoloQ Lab / Edición / Ayuda». Las acciones de datos y actualizaciones siguen disponibles dentro de Datos y conexiones. Las ilustraciones siguen el formato de [Data Dragon de Riot](https://developer.riotgames.com/docs/lol#data-dragon_champions).
