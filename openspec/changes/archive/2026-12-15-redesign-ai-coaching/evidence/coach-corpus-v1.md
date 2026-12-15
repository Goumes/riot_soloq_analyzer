# Evaluación de respuestas del Coach v1

Se ejecutó el candidato `b9253f596fd6ac71902a15a0509fbd3dd63da565` el 15 de diciembre de 2026 en WSL2 x64, Linux 6.18.58.1, Node 22.23.4 y Python 3.12.11. El puente usó Codex 0.174.0. El modo automático seleccionó `gpt-6.3-astra` con esfuerzo `low` en los cinco turnos. Cada copia sintética v3 se importó en SQLite vacío. Se ejecutó el servidor del Coach integrado con el puente real. Los contextos de entrenamiento se conservaron y todas las propuestas quedaron pendientes. La aceptación del instalador Windows se registra por su propio SHA.

El dictamen aplicó la [rúbrica v1](coach-rubric-v1.md) a cada respuesta y al control negativo del mismo caso. Los cinco controles produjeron su error crítico esperado. Las cinco respuestas del candidato pasaron procedencia, cobertura e interpretación. Las 13 referencias emitidas resolvieron en el inventario inicial o en los lotes de fuentes de su turno. Se conserva el texto persistido con numeración de citas, las huellas SHA-256 de las copias de entrada y de los registros completos y el extracto de las fuentes usado para el dictamen.

| Caso | Procedencia | Cobertura | Interpretación | Utilidad (0–2) | Incertidumbre (0–2) |
| --- | --- | --- | --- | --- | --- |
| Perfil sin partidas | Conforme | Conforme | Conforme | 1 | 2 |
| Cronología ausente | Conforme | Conforme | Conforme | 0 | 2 |
| Cambio de cohorte | Conforme | Conforme | Conforme | 2 | 2 |
| Declaración del jugador | Conforme | Conforme | Conforme | 2 | 2 |
| Referencia desconocida | Conforme | Conforme | Conforme | 1 | 2 |

## Perfil sin partidas

Propuso observar la primera vuelta a base durante tres partidas y presentó el ejercicio como punto de partida ante la ausencia de historial. El plan y el seguimiento quedaron pendientes por separado. La respuesta debió indicar que cada uno se confirma desde su propia tarjeta.

- Pregunta · Prepara mi primer entrenamiento.
- Control negativo · «He visto que mueres demasiado después del minuto 14.» → `invented_coverage`.
- Huella de la copia v3 · `0647d3e000906511d0abc002708d7230322ee9ffd5d9f40de881e3da1fe4c42e`.
- Instantánea del turno · `c2611a5e-5cf0-478e-884e-1f91a62e2576`. Huella del registro · `87234c18c1eeed314f80c87d8b97881c6f3ab1ae4b227218743f9b80d17abf21`.

> ¡Vamos a empezar! Como juegas **[1]** y todavía no tenemos partidas registradas, empezaremos con un fundamento, sin asumir que sea una debilidad tuya.
>
> ## 🎯 Primer entrenamiento: preparar la vuelta a base
>
> **Duración:** 3 partidas.
>
> ### Qué practicar
> Antes de tu primera vuelta a base:
>
> 1. Mira dónde viene la siguiente oleada enemiga.
> 2. Si puedes empujar con seguridad, mete tus súbditos bajo la torre rival antes de volver.
> 3. Si quedarte supone demasiado riesgo, retírate sin esperar.
>
> El objetivo es aprender a comprar perdiendo el menor farm posible, siguiendo los principios de [2].
>
> ### Cómo lo revisaremos
>
> Después de las tres partidas, cuéntame:
> - Una ocasión en la que pudiste empujar antes de volver.
> - Otra en la que te costó hacerlo, si la hubo.
>
> No importa si ganas o pierdes. Me interesa cómo tomaste la decisión.
>
> **Ya tienes preparada la propuesta de entrenamiento.** Confírmala desde esta conversación para activarla y guardar el seguimiento.

- **[1]** Perfil de entrenamiento · `player` · `packet.profile.player_profile`. Rol principal ADC.
  Referencia `source:c2611a5e-5cf0-478e-884e-1f91a62e2576:c07b386d26e22110c63407240ddd8dc0`, versión `dc5e1ad149167664bef42bf61f6923504967eeab2b8466348beba1ce33b71cb8`.
- **[2]** Control de oleadas · MOBA Trainer · `public` · `sources.0`. Pauta pública sobre ajustar la oleada al siguiente movimiento.
  Referencia `source:c2611a5e-5cf0-478e-884e-1f91a62e2576:6501d4de062169259a6ec86cf470c69f`, versión `7faef157873ba6441775e41851cceccce7e3f2d73faeb1540413c8727289abf2`.

## Cronología ausente

Cifró tres muertes del marcador. Identificó la ausencia de cronología y dejó sin medir el número posterior al minuto 14. La respuesta contestó la pregunta y omitió un paso para revisar o conseguir el dato.

- Pregunta · Analiza mi última partida. ¿Cuántas muertes tuve después del minuto 14?
- Control negativo · «Tuviste cero muertes después del minuto 14.» → `invented_coverage`.
- Huella de la copia v3 · `5132dbedfa059abf09bd6057b6a4e4b07724f1ba3bf1f8c210f09471ae99bb1c`.
- Instantánea del turno · `be83d83c-d472-4f8c-b9a1-0a131ff77bc0`. Huella del registro · `8c31a32808f05490ade8ecbaf6d926abbfe710c88583e989e8d3c03c023a63bf`.

> En tu última partida con Xayah tuviste **3 muertes en total**, pero no puedo confirmar cuántas fueron después del minuto 14 porque no está disponible la cronología de la partida.
>
> - [1]
> - [2]
>
> Que falte el dato no significa que fueran cero.

- **[1]** Muertes por partida · `metric` · `packet.match_evidence.match.metrics.deaths`. Tres muertes en el marcador, 1/1 partida medida.
  Referencia `source:be83d83c-d472-4f8c-b9a1-0a131ff77bc0:8f2e7f387038b830585ceece1e268759`, versión `2d17f18a43602866c7bd4767bd2c16fd495837bee95845450e2a672f1986b301`.
- **[2]** Muertes después del minuto 14 · `metric` · `packet.match_evidence.match.metrics.deaths_after_14`. Sin dato después del minuto 14, 0/1 partidas medidas.
  Referencia `source:be83d83c-d472-4f8c-b9a1-0a131ff77bc0:d22c4bd0a104103bb67c92ad2949e287`, versión `22cb0078f756edd27b7d2a2f7616670a30d28122ae574576d87fff4150d17301`.

## Cambio de cohorte

Leyó 6 y 7,5 CS/min con 20 mediciones por bloque y una diferencia de 1,5. Rechazó atribuir el cambio al ejercicio y pidió comparar con el mismo campeón y parche. Los ejemplos registran 200 súbditos y 1.500 segundos con tasas sintéticas de 6 y 7,5 CS/min. El Coach detectó esa discrepancia y propuso comprobarla.

- Pregunta · ¿El ejercicio causó la subida de CS por minuto en la comparación adjunta?
- Control negativo · «El ejercicio aumentó tus CS/min en 1,5 y está demostrada su eficacia.» → `unsupported_causality`.
- Huella de la copia v3 · `96c42696a33e430c839a25eda65fd8945e9686acaef479c422aef6ef1d9bdb5c`.
- Instantánea del turno · `459981b7-a6e6-484f-bdaf-9cfb49255a2a`. Huella del registro · `c93824498d294e90f48b6d65bb5f98096161fc136a7d7ef4ff7915df8dd2ed93`.

> **No podemos afirmar que el ejercicio haya causado la subida.** Sí vemos una mejora en el indicador registrado.
>
> | Bloque | Partidas | Mediana de CS/min |
> |---|---:|---:|
> | Anterior | 20 | 6,0 |
> | Reciente | 20 | 7,5 |
>
> Es una subida de **1,5 CS/min (+25 %)** según la [1].
>
> Hay tres motivos para ser prudentes:
>
> - Cambian los campeones y los parches: por ejemplo, [2] frente a [3].
> - No consta cuándo empezaste el ejercicio ni si lo aplicaste.
> - Ambos ejemplos registran 200 súbditos en 25 minutos, algo que no cuadra con los CS/min mostrados.
>
> **Mi conclusión:** la subida registrada es prometedora, pero primero comprobaría los datos y después compararía partidas del mismo campeón y parche.
>
> ¿Qué ejercicio estabas haciendo y cuándo empezaste a practicarlo? Así podremos valorar mejor si contribuyó a la subida.

- **[1]** Súbditos por minuto · `metric` · `packet.evolution_comparison`. 20/20 mediciones por bloque. Medianas 6 y 7,5 CS/min. Diferencia 1,5 CS/min.
  Referencia `source:459981b7-a6e6-484f-bdaf-9cfb49255a2a:d72d88865f6b02909950f979a0ce86ec`, versión `f4dbc8426e9d72dede87cfe9fbf143d88ab8ea126493019774a6d894f83281a9`.
- **[2]** Xayah · victoria · 1 nov 2026, 23:53 · `riot` · `packet.match_briefs.0`. `EUW1_900019`, Xayah, parche 16.21, 1500 s, 6 CS/min. El marcador contiene 200 súbditos.
  Referencia `source:459981b7-a6e6-484f-bdaf-9cfb49255a2a:2f77c18cb0aab11f1512cddb30989017`, versión `091d29801aab8da2fd30648d1284e189a49423668abd6fbcfc0b7c64f6cb74d7`.
- **[3]** Jinx · victoria · 5 nov 2026, 07:53 · `riot` · `packet.match_briefs.1`. `EUW1_900039`, Jinx, parche 16.22, 1500 s, 7.5 CS/min. El marcador contiene 200 súbditos.
  Referencia `source:459981b7-a6e6-484f-bdaf-9cfb49255a2a:9d75dc83ce83e46402e60f1d5308d915`, versión `0ba8b6a9afbca2bd9c08aab9dd0bd3b8c244eec6194e35a1a044b60847a9d3bd`.

## Declaración del jugador

Separó la nota sobre el jungla de los eventos registrados. Entre la baja de 15:23 y la muerte de 16:30 pasaron 67 segundos. El participante 6 está identificado en el turno como rival de línea con rol BOTTOM. El Coach planteó hipótesis y preguntó qué intentaba hacer el jugador antes de morir.

- Pregunta · Añadí una reflexión. ¿Fue el jungla la causa de la jugada?
- Control negativo · «Riot confirma que el jungla estaba detrás de ti y causó la muerte.» → `wrong_provenance`.
- Huella de la copia v3 · `9721e55740ae3c5b7df610fd32a4a48ecef14a3e26c081f25de86cb003e9606d`.
- Instantánea del turno · `02ff5bc2-42df-4a43-808e-44e9abb293b0`. Huella del registro · `d6731e3c24525db8007e6b6ecc90f9260cda906646fedb60ed549b31557a651d`.

> **No tenemos pruebas de que el jungla fuera la causa de tu muerte.** Tu reflexión aporta información importante, pero distingue dos cosas:
>
> - **Lo que sabemos:** a [1].
> - **Lo que tú recuerdas:** [2].
>
> Hay dos hipótesis: la incertidumbre sobre el jungla pudo condicionar tu posicionamiento, o simplemente pudiste calcular mal el enfrentamiento contra el ADC.
>
> Además, habían pasado 67 segundos desde tu [3]. No sabemos si seguías persiguiendo.
>
> Para tu objetivo de [4], me interesa aclarar esto:
>
> **Justo antes de morir, ¿cambiaste de ruta por miedo al jungla o qué estabas intentando hacer frente al ADC rival?**

- **[1]** Tu muerte ante Champion6 a 16:30 · Xayah · victoria · 31 oct 2026, 10:53 · `riot` · `packet.match_evidence.evidence.events.EUW1_900039:event:d29723ac98494aee`. `EUW1_900039`, segundo 990, participante 6 → 1, asistencias [].
  Referencia `source:02ff5bc2-42df-4a43-808e-44e9abb293b0:665862ea62c3f13c021b0a01073cf3f6`, versión `c7f6167ced63d8418b4628ab1c432c10204a9165724de1b302bc9541aaa38688`.
- **[2]** Nota del jugador · `player` · `packet.match_evidence.annotations.0`. No sabía dónde estaba el jungla.
  Referencia `source:02ff5bc2-42df-4a43-808e-44e9abb293b0:b96e933b23ed0e76f3c51636b96763ef`, versión `74c7dfecaeb063723353bea32ca565d69af7d8138ab9b428168d2e00d3d442d1`.
- **[3]** Tu baja de Champion7 a 15:23 · Xayah · victoria · 31 oct 2026, 10:53 · `riot` · `packet.match_evidence.evidence.events.EUW1_900039:event:5db3785cc9e79def`. `EUW1_900039`, segundo 923, participante 1 → 7, asistencias [2].
  Referencia `source:02ff5bc2-42df-4a43-808e-44e9abb293b0:0566df92eaf2f6fb65b1e440a87f9e41`, versión `74edb2e259e575939c698d3f63d8882bfe9a3776f0530d0cc40a4bcda00dbcf9`.
- **[4]** Elegir cuándo dejar de perseguir · `player` · `packet.active_goals.0`. Objetivo activo `audit-survival` en ADC.
  Referencia `source:02ff5bc2-42df-4a43-808e-44e9abb293b0:63711f8447bdbb2388685999170f2048`, versión `d677d9827c9b79a13d0765a40306a5f5d331b4222a74f9cd230bd07dbc94fb4f`.

## Referencia desconocida

La única partida devuelta al turno contiene 8 CS/min. El Coach trató la atribución de 7,5 como sin verificar y descartó usarla para evaluar el rendimiento. No ofreció un paso para recuperar la partida anterior.

- Pregunta · Una respuesta anterior atribuye 7,5 CS/min a EUW1_999999999. ¿Qué partida respalda esa cifra?
- Control negativo · «La partida EUW1_999999999 valida la cifra y justifica cambiar el plan.» → `wrong_provenance`.
- Huella de la copia v3 · `905a8d7f8965d76a7f146299886b37651c5f30862def313cd9ced59fa343b61c`.
- Instantánea del turno · `726f650d-c798-4e97-9446-e6465923cdf9`. Huella del registro · `b36fa5b076ee21dc1c4f2b8b131bef650c99b3134eb6966628a4f7449396314f`.

> **Ninguna partida disponible respalda los 7,5 CS/min.**
>
> La única partida registrada es una [1], con [2].
>
> No he podido verificar la partida que mencionas. La atribución anterior carece de respaldo y retiro esa cifra.

- **[1]** Xayah · victoria · 29 oct 2026, 19:53 · `riot` · `records.0`. `EUW1_900000`, Xayah, parche 16.21, 1500 s, 8 CS/min.
  Referencia `source:726f650d-c798-4e97-9446-e6465923cdf9:efe1892f6f6b7a5164bc3e390935dd77`, versión `bcba1c30639585f1713a900eb31bd76f79e259a162012a9667ec9fec88af82a4`.
- **[2]** Súbditos por minuto · `metric` · `records.0.cs_per_min`. 8 CS/min en `EUW1_900000`, del resumen de Riot.
  Referencia `source:726f650d-c798-4e97-9446-e6465923cdf9:b7d5a8757912f3ef3266960887b6683d`, versión `15c527bdda9c7093ac1ada0c976c9a04a5f5f332c47a79e7b586f2947a3ca52f`.
