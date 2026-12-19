# Tasks

## 1. Acuerdo y evidencia compartida

- [x] 1.1 Extender el objetivo y la revisión con el acuerdo versionado del diseño. Documentar el contrato y probar en `training-outcomes.test.ts` dos objetivos distintos para el mismo historial, uno sin métrica, más una serie v1 sin cambios.
  - Comprobar que un objetivo nuevo de supervivencia admite criterio propio y que una serie v1 conserva sus bloques y umbral tras recargar sin transmitirlos al alta nueva.
- [x] 1.2 Implementar la composición validada de medidas sobre datos y eventos disponibles. Probar los dos ejemplos de `competitive-analytics`, los extremos temporales, duplicados, cero, ausencia, denominador vacío, unidades incompatibles y rechazo de expresiones arbitrarias.
- [x] 1.3 Actualizar localmente la lectura común por partida y por periodo al sincronizar, incluso con el Coach desconectado. Comprobar que la cobertura parcial se comunica sin solicitar partidas anteriores a Riot. Verificar con entradas idénticas la paridad de Plan, Evolución y contexto del Coach, filtros, correcciones, referencias y límites de inferencia antes y después de cumplir la cobertura.
  - Consumir el resultado confirmado de la tarea 2.2 de sincronización. Verificar altas repetidas, cambio de perfil y selección editable sin duplicados. Marcar como histórica la lectura fechada si cambia la definición o su evidencia.
- [x] 1.4 Guardar versiones, declaraciones y decisiones en el perfil. Documentar compatibilidad de copias y probar en SQLite recarga, ida y vuelta completa y segmentada, referencias cruzadas, versiones inválidas y reintentos sin perder el estado anterior.

## 2. Descubrimiento y plan

- [x] 2.1 Exponer al Coach las operaciones verificables y admitir propuestas cualitativas, medibles y mixtas. Actualizar contratos y fixtures afectados. Probar validación del puente y servidor, rechazo de reglas incompatibles y confirmación de una sola versión.
  - Probar con el mismo ejemplo Python y TypeScript una condición sin plazo numérico, sin introducir cinco partidas al omitir el campo. Conservar la validación de `get_pattern_examples` y comprobar que mencionar una muerte no impone un objetivo ni ejemplos ajenos a la pregunta.
- [x] 2.2 Conectar Inicio con el diagnóstico y la elección del jugador. Verificar con conversaciones sintéticas las dos entradas, hipótesis contradictorias, ausencia de historial, elección alternativa y salida sin guardar.
- [x] 2.3 Presentar el acuerdo en Inicio y Plan, con edición manual. Retirar en el nuevo recorrido las asignaciones por palabras, las métricas de reserva y los plazos implícitos. Probar que dos perfiles con los mismos datos muestran acciones distintas y que las estadísticas generales siguen accesibles.
  - Con varios ejercicios activos, probar la propuesta del Coach, la elección alternativa, el cambio por teclado sin conexión, la recarga y el cierre del principal. Verificar una sola acción destacada, acceso al resto y conservación de registros y borradores en sus ejercicios originales.

## 3. Práctica, revisión y cierre

- [x] 3.1 Incorporar el registro breve y su corrección a las anotaciones. Verificar pregunta personal y recordatorio sin conexión, selección tras varias partidas y omisión sin penalización. Probar desde Inicio con teclado las tres respuestas, omisión, fallo, reintento, persistencia de notas y cambio de perfil durante el guardado.
- [x] 3.2 Mostrar la evolución por partida y abrir su evidencia con retorno al ejercicio. Verificar en navegador una primera partida, una sin ocasión, una sin datos y una comparación elegible, también con el Coach desconectado.
- [x] 3.3 Distinguir consejo breve por partida y revisión de sesión con selección editable. Probar consejo con y sin reflexión, una acción vinculada al ejercicio y continuidad de la sesión sin cambiar el plan. Probar con proveedor simulado cero turnos al sincronizar, navegar o reconectar y uno al solicitar y reintentar, sin incluir ni alterar borradores. Verificar confirmación e historial al mantener, ajustar o cerrar y elegir otra prioridad.
  - En el mismo turno de revisión, contrastar un logro cerrado con evidencia posterior medible y cualitativa. Probar una jugada duplicada, falta de contexto, partida previa al cierre, abandono y reaparición fundada. Verificar enlaces, prioridad razonada, ausencia de alertas y descargas, rechazo, aplazamiento y confirmación única con el cierre intacto.
- [x] 3.4 Verificar el recorrido conjunto con dos perfiles y revisión independiente. Ejecutar typecheck, lint, pruebas web, build antes de E2E, suite Python del puente y `npm run spec:check`. Registrar SHA, entorno, resultados y límites para `validate-strategic-outcomes`, sin atribuir utilidad longitudinal a los ensayos sintéticos.
