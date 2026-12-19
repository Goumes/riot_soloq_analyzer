## 1. Comparaciones repetidas

Entrada de 1.1 acordada el 19 de diciembre de 2026. Aplicar el [umbral de una muerte menos por partida de media](design.md#decisions) antes de consultar resultados.

- [x] 1.1 Versionar un protocolo inicial con métrica, umbral práctico, línea base y al menos dos ventanas posteriores disjuntas. Verificar que el protocolo guardado permite reproducir las tres ventanas sin solapamiento.
- [x] 1.2 Probar cambio por debajo del umbral, cambio consistente, bloques mezclados, dependencia por sesión y datos insuficientes. Contrastar con `evolution-uncertainty.test.ts` los supuestos del estimador.
- [x] 1.3 Verificar valores, citas, incertidumbre y exclusiones idénticos en Plan, Evolución y Coach tras reabrir el perfil. Corregir una fuente y comprobar que la revisión anterior sigue fechada y recuperable.

## 2. Decisión del jugador

- [x] 2.1 Probar mantener, ajustar y cerrar con confirmación, reintento y cambio de perfil, preservando la línea base e historial. Evaluar ejercicios y recomendaciones repetidas o sin señal con la rúbrica de `redesign-ai-coaching`.

## Registro de ejecución

- 1.1 Protocolo v1 serializado y reabierto en memoria. Dos pruebas verifican selección, ventanas disjuntas, rechazo de solapamiento, corrección y referencia fija. SQLite reabierto y tres ventanas de diez reproducidas por training-outcome-storage.test.ts.
- 1.2 Verificada en Node 22.23.4. Las seis pruebas de training-outcomes.test.ts y cuatro de evolution-uncertainty.test.ts pasan. Se usan sumas enteras antes de dividir. El intervalo para medianas de CS por minuto no se traslada a medias de muertes.
- 1.3 SQLite y Coach verificados al corregir un marcador. Plan y Evolución mantienen la misma referencia al recargar en Chromium. El historial conserva la revisión fechada tras una corrección.
- 2.1 Pruebas de confirmación, reintento y cambio de perfil superadas en SQLite. Chromium verificó el ajuste, cierre, aislamiento y rechazo de ediciones sin confirmar. Evaluación registrada a continuación.

## Evaluación de las recomendaciones

Aplicación de la rúbrica de Coach v1 de `2026-12-15-redesign-ai-coaching` a los mensajes deterministas de `outcomeReport` en los casos sintéticos de `training-outcomes.test.ts`. Puntuaciones de utilidad e incertidumbre sobre dos.

| Evidencia | Orientación y límite | Utilidad | Incertidumbre |
|---|---|---|---|
| 50, 45 y 35 muertes por diez partidas | Solo el segundo descenso alcanza una muerte por partida. Comparar campeón y parche en una partida por bloque. | 2 | 2 |
| 50, 40 y 40 en sesiones separadas | Contrastar una reflexión por bloque antes de mantener. La repetición observada no demuestra causalidad. | 2 | 2 |
| Nueve marcadores válidos de diez | Comprobar marcadores. Falta una medida y no se imputa cero. | 2 | 2 |
| Sesión compartida | Separar las sesiones antes de interpretar el resultado. | 2 | 2 |

Procedencia, cobertura e interpretación conformes en los cuatro casos. Las citas identifican las partidas de cada bloque y la lectura advierte que no hay intervalo validado. La prueba de almacenamiento rechaza el ajuste que repite el ejercicio vigente. Mantenerlo exige confirmación. Esta revisión no evalúa nuevas conversaciones generadas ni resultados reales del jugador.

La revisión independiente detectó vías de cambio de estado sin confirmar, confirmaciones desactualizadas, historial terminal o ejercicio inválido en copias y partidas futuras. Se corrigieron y se añadieron pruebas de regresión.

## Verificación de 1.1 a 2.1

[PR #57](https://github.com/Goumes/riot_soloq_analyzer/pull/57) integrada en `54f751f58adc0765e693334c442af7b165478f5e`. Se comprobó la igualdad del árbol con el candidato. En WSL2 x64 con Node 22.23.4, SQLite y Playwright 1.64.1, la implementación de `6facd94` superó `npm run check:core` (280 pruebas web y cinco del repositorio), `npm run build` y tres recorridos Chromium con `npm --prefix web run test:e2e -- ux.spec.ts -g 'seguimiento confirmado|indicador filtrado|textos secundarios'`. También pasaron el control de formato y `npm run spec:check`. El ZIP de Windows `2bfa906` corresponde a la revisión anterior de interfaz.
