# Selección de modelos en Codex

Comprueba el catálogo de la sesión con el selector de modelos o con `model/list` del app-server. Usa los identificadores, esfuerzo predeterminado y opciones admitidas que devuelva la sesión autenticada. El catálogo del cliente y los parámetros aceptados por un lanzador local pueden diferir de los permisos de la cuenta. [Modelos de Codex](https://learn.chatgpt.com/docs/models) · [App-server](https://learn.chatgpt.com/docs/app-server#models).

En Codex CLI 0.173.0, `codex debug models` permite inspeccionar el catálogo del cliente sin iniciar un turno. Los identificadores comprobados son `gpt-6.2-sol`, `gpt-6.2-astra`, `gpt-6.1-terra` y `gpt-6-luna`. `xhigh` representa Extra High. El catálogo muestra `medium` como valor base de Luna y la guía recomienda empezar en High. Usa la selección nativa y ajusta según la tarea. [Esfuerzo recomendado por modelo](https://learn.chatgpt.com/docs/models#pick-a-reasoning-effort).

Usa primero búsquedas, scripts, compiladores y pruebas para reunir evidencia reproducible. Elige el esfuerzo inicial por tramo, según la incertidumbre y las consecuencias de equivocarte.

| Tramo | Esfuerzo inicial | Cuándo ajustarlo |
|---|---|---|
| Edición acotada con aceptación clara, como corregir enlaces y comprobar los destinos | Bajo, con un modelo que lo admita | Sube a medio si aparecen decisiones funcionales y vuelve a bajo para las correcciones mecánicas. |
| Cambio funcional o depuración ordinaria, como corregir un filtro y comprobar sus escenarios | Medio | Sube a alto si las pruebas dejan abierta una decisión de alto impacto. Vuelve a medio al aclarar el contrato. |
| Decisión de alto impacto, como elegir una estrategia de recuperación ante una migración interrumpida | Alto | Formula la decisión y reúne la evidencia. Usa un modelo más capaz o un esfuerzo superior admitido si persiste una incertidumbre relevante o el coste de error lo justifica. Reduce a medio o bajo cuando queden pasos funcionales o mecánicos, respectivamente. |

Si la sesión tiene modelo o esfuerzo fijos, conserva la selección efectiva y aplica las mismas comprobaciones. Si el coste de error o el trabajo restante justifican otra selección, deja un punto recuperable con la tarea, la revisión, la evidencia y la decisión pendiente para retomarla en otra sesión.

El agente principal conserva la exploración, la implementación y la decisión. Si las comprobaciones propias son insuficientes para una revisión independiente imprescindible o una comprobación especializada que pueda cambiar una decisión relevante, busca primero una revisión humana disponible que cubra el criterio. Si hace falta un subagente y la sesión lo permite, encárgale una pregunta concreta con los archivos, el criterio y la evidencia reunida. Elige su esfuerzo según la incertidumbre de esa pregunta, por ejemplo alto para revisar el riesgo de pérdida de datos en una migración. Evita la delegación anidada. El agente principal contrasta los hallazgos, decide y repite las comprobaciones afectadas. [Subagentes](https://learn.chatgpt.com/docs/agent-configuration/subagents) · [Configuración](https://learn.chatgpt.com/docs/config-file/config-reference).

Usa el proveedor y la sesión autenticada del usuario. Registra el modelo y esfuerzo efectivos junto a la evidencia cuando el cliente los exponga. Añade datos de consumo cuando estén disponibles y registra el retrabajo observado.
