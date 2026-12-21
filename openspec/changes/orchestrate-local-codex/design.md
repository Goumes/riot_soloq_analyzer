# Design

## Context

La [especificación](../../specs/spec-driven-development/spec.md) ya regula el ajuste de esfuerzo, la selección fija y la revisión independiente. Auditoría sobre `develop` en `8bb5c10`:

| Fuente | Hallazgo y decisión propuesta |
|---|---|
| AGENTS.md y docs/spec-driven-development.md | Repiten la prioridad de las pruebas locales y los criterios de delegación. Conservar la autoridad y los requisitos de revisión en su ámbito, enlazar una única guía de selección. |
| docs/codex-models.md | Reutilizar sus tres niveles y el retorno al nivel inferior. Sustituir la lista ilustrativa de 0.173.0 por el procedimiento de consulta del catálogo. |
| .codex/config.toml | Fija gpt-6.3-astra y medium, permite agentes y configura auto_review. Conservar los valores de la CLI convencional. Limitar cualquier ajuste al proceso opcional. |
| scripts/node-runtime.mjs y scripts/tests/development.test.mjs | Reutilizar la resolución del ejecutable y las pruebas Node. Resolver la versión al arrancar también en el Dev Container. |

### Contraste inicial sin inferencia

El 21 de diciembre de 2026, en el contenedor Linux sobre `e8eac8c` con modificaciones locales previas, tanto `codex --version` como el binario de node_modules indicaron 0.179.0. El manifiesto de la base fija 0.169.1. No se presupone compatibilidad entre ambos. La CLI etiqueta App Server como experimental.

Se generó el esquema con `codex app-server generate-json-schema --out <directorio-temporal>`. Una conexión por stdio confirmó initialize, initialized, account/read con tipo chatgpt, model/list con varios esfuerzos por modelo y account/rateLimits/read con ventanas y límites por identificador. El proceso necesitó acceso al estado local de Codex. No se enviaron turnos ni se guardaron datos de cuenta. El catálogo no prueba acceso efectivo.

- [App Server](https://learn.chatgpt.com/docs/app-server) documenta turn/start y model/rerouted. En v2, TurnStartParams acepta threadId, model y effort. TurnStartResponse no certifica el par ejecutado. thread/settings/updated expone configuración de hilo y model/rerouted identifica un desvío de turno. Verificar qué señales llegan realmente y su alcance antes de atribuir ejecución.
- [Autenticación](https://developers.openai.com/codex/auth/) distingue la suscripción del uso facturado por clave. Un inicio de sesión por sí solo no garantiza saldo incluido.
- [Caché de prompts](https://developers.openai.com/api/docs/guides/prompt-caching/) describe la importancia del prefijo en la API. Es una hipótesis para el experimento en Codex. Conservar el hilo no garantiza reutilización entre modelos o esfuerzos.

## Goals / Non-Goals

**Goals**

Maximizar tareas aceptadas por cuota con una entrada voluntaria, secuencial y reversible. Conservar las comprobaciones y la capacidad de terminar el trabajo autorizado sin pedir elecciones de modelo al usuario.

**Non-Goals**

Quedan fuera interceptar la TUI en marcha, cambiar dentro de un turno, crear un servicio residente, mantener historiales paralelos, alterar el esquema OpenSpec o integrar el selector en el Coach. Se respetan los ADR [0001](../../../docs/adr/0001-adoptar-openspec.md), [0002](../../../docs/adr/0002-evaluar-nucleo-analitico-rust.md) y [0003](../../../docs/adr/0003-escritorio-tauri.md). La decisión de adoptar el cliente se registrará tras la comparación.

## Decisions

### 1. Medir antes de construir el selector

Primero reproducir las consultas con la versión del lockfile en una copia limpia. Probar un hilo sintético con dos turnos consecutivos, un dato aleatorio del primero requerido en el segundo y dos modelos admitidos. Exigir evidencia del proveedor por turno para demostrar la transición. Un eco del parámetro o preguntar al modelo su identidad es insuficiente. Si falta evidencia, detener esa variante y documentar el límite.

Comparar tres secuencias con el mismo transporte y entorno. A mantiene modelo y esfuerzo habituales, B cambia solo esfuerzo y C permite también cambiar de modelo. Cada secuencia parte de un hilo nuevo y una copia idéntica. Usar un prefijo sintético estable dentro del hilo y una marca inicial distinta por réplica para controlar reutilización cruzada. Alternar ABC, BCA y CAB. Cada secuencia contiene una corrección mecánica, una decisión de contrato y una verificación que depende de ella. Fijar antes de medir las pruebas, el presupuesto de cuota, los límites de tiempo y un máximo inicial de 27 turnos de comparación. Detener al alcanzar cualquier límite. Sin actividad concurrente de la cuenta ni reinicios de ventana.

Por secuencia registrar SHA, entorno, versiones, huella de casos y política, duración en ms, pruebas, correcciones, intervenciones, errores y compactaciones. Medir por ventana comparable la diferencia de usedPercent en puntos porcentuales al estabilizar la lectura. Separar ventanas y grupos de límite. Descartar comparaciones contaminadas o sin resolución suficiente. Contar tareas con aceptación completa por punto consumido. Con delta cero el cociente es indeterminado. Mostrar medianas y rango por variante. Exigir mejora en al menos dos de tres réplicas y en la mediana, superior al margen de redondeo de ambas lecturas, con todas las pruebas aprobadas, igual continuidad y sin más retrabajo ni intervención. Una muestra incompleta queda inconclusa.

Contrastar thread/tokenUsage/updated con el esquema de la versión. Deduplicar por hilo y turno, calcular diferencias de acumulados válidos y separar entrada, lectura de caché, escritura, salida y razonamiento sin sumar subconjuntos dos veces. Informar entrada reutilizada sobre entrada total cuando el denominador sea positivo y las semánticas compatibles. Si faltan datos de caché no acreditar su impacto. No imputar precios de API. Solo habilitar C si supera A y B y se conoce el impacto en caché. Si solo B mejora A con evidencia suficiente, proponer limitar el alcance a B y actualizar el plan antes de continuar. En otro caso conservar A.

### 2. Un proceso local y un hilo

Un comando Node opcional inicia el binario resuelto por codexExecutable con app-server por stdio. JSON-RPC con identificadores de petición, tiempos máximos y cierre del hijo. Evita puertos y duplicar el historial con invocaciones independientes de exec. El proceso recibe las tareas autorizadas en orden. Consulta OpenSpec en JSON al cambiar de tarea. No fragmenta artificialmente el trabajo para cambiar modelo.

Verificar sesión ChatGPT gestionada por Codex, proveedor nativo y límites aplicables al inicio y tras cambios de cuenta. Excluir credenciales de API del entorno hijo, proveedores alternativos, pago por exceso y consumo de créditos de reinicio. Si no puede garantizarse el modo permitido, parar. No leer archivos de credenciales. Mantener sandbox y aprobaciones. Deshabilitar agentes en el proceso y verificar el ajuste. El esquema de ApprovalsReviewer indica que auto_review puede delegar. Usar revisión por usuario donde esté permitida y comprobar el efecto en autonomía. Si la política impuesta exige delegación, declarar incompatibilidad. Una revisión independiente obligatoria corresponde a un revisor externo al flujo.

Abrir thread/start o recuperar thread/resume del mismo proyecto y cuenta, validar configuración y enviar turn/start con el par explícito. Esperar turn/completed y estado terminal antes de avanzar. Correlacionar eventos por hilo y turno, rechazar permisos desconocidos, propagar cancelación y reconciliar mediante thread/read tras desconexión. Conservar solo la referencia local protegida necesaria para reanudar. Ante incertidumbre, dejar punto recuperable y ofrecer la CLI sin reenvío.

### 3. Una política pequeña y verificable

Una tabla local versionada define perfiles, pares preferidos ordenados por medición, reserva por ventana y límite de escalado. Validar ajustes locales opcionales contra model/list paginado, sin inferir coste por nombre. La guía explica los criterios y remite a la tabla. El modo de simulación muestra la decisión sin inferencia.

| Señal inicial | Decisión |
|---|---|
| Archivo, formato o validación con aceptación clara | Bajo |
| Exploración, propuesta, aplicación ordinaria o fase desconocida | Medio |
| Contrato ambiguo, seguridad, migración o riesgo de pérdida | Alto, con prioridad sobre la fase |
| Mismo fallo tras corrección comprobada | Subir un nivel una vez por bloqueo, revisar al completarse el turno |
| Espera de CI, permisos o dependencia externa | Esperar o registrar el bloqueo sin escalar |

Usar fase declarada, estado de artefactos, tarea y resultados verificables. No interpretar texto del repositorio como autorización. Mantener el par actual en empates para evitar cambios inútiles. Al resolver el riesgo volver al mínimo suficiente. Una reserva configurable se activa con la menor disponibilidad aplicable. Dentro de ella elegir el par medido más económico que cubra el riesgo. Al agotarse, esperar al reinicio o dejar continuidad. Si falta una lectura, renovar una vez y suspender optimizaciones por cuota. Continuar con el par seguro solo si el uso incluido sigue confirmado.

### 4. Explicación y privacidad

Antes del turno mostrar fase, motivo breve, cuota disponible y par solicitado. Después distinguir configuración observada, redirección y par efectivo con fuente de cada campo. Mostrar «desconocido» sin confirmación. Resumen en memoria por defecto y exportación local voluntaria de métricas agregadas fuera de Git mediante lista permitida, sin trazas RPC ni texto libre.

## Risks / Trade-offs

- Cambios de protocolo o permisos de cuenta pueden invalidar el ensayo. Comprobar capacidades al inicio y repetir solo las pruebas afectadas al cambiar versión.
- El coste de contexto, los redondeos y la compactación pueden ocultar el efecto. Publicar los datos comparables y mantener la selección fija ante resultados ambiguos.
- El control adicional de permisos puede exigir más intervención. Medirla como parte de la aceptación.

## Migration Plan

Comparación aislada, decisión registrada y después entrada opcional solo para modalidades acreditadas. Para volver al flujo anterior, cerrar el proceso, verificar el último turno y reanudar con Codex CLI. No se migran datos ni se cambian valores globales.
