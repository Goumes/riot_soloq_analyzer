## 1. Comparaciones repetidas

Entrada de 1.1 acordada el 19 de diciembre de 2026. Aplicar el [umbral de una muerte menos por partida de media](design.md#decisions) antes de consultar resultados. Pendientes la versión, la persistencia y las pruebas del protocolo.

- [ ] 1.1 Versionar un protocolo inicial con métrica, umbral práctico, línea base y al menos dos ventanas posteriores disjuntas. Verificar que el protocolo guardado permite reproducir las tres ventanas sin solapamiento.
- [ ] 1.2 Probar cambio por debajo del umbral, cambio consistente, bloques mezclados, dependencia por sesión y datos insuficientes. Contrastar con `evolution-uncertainty.test.ts` los supuestos del estimador.
- [ ] 1.3 Verificar valores, citas, incertidumbre y exclusiones idénticos en Plan, Evolución y Coach tras reabrir el perfil. Corregir una fuente y comprobar que la revisión anterior sigue fechada y recuperable.

## 2. Decisión del jugador

- [ ] 2.1 Probar mantener, ajustar y cerrar con confirmación, reintento y cambio de perfil, preservando la línea base e historial. Evaluar ejercicios y recomendaciones repetidas o sin señal con la rúbrica de `redesign-ai-coaching`.
