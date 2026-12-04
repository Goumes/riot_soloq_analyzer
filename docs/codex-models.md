# Selección de modelos en Codex

Comprueba el catálogo de la sesión con el selector de modelos o con `model/list` del app-server. Usa los identificadores, esfuerzo predeterminado y opciones admitidas que devuelva la sesión autenticada. El catálogo del cliente y los parámetros aceptados por un lanzador local pueden diferir de los permisos de la cuenta. [Modelos de Codex](https://learn.chatgpt.com/docs/models) · [App-server](https://learn.chatgpt.com/docs/app-server#models).

En Codex CLI 0.173.0, `codex debug models` permite inspeccionar el catálogo del cliente sin iniciar un turno. Los identificadores comprobados son `gpt-6.2-sol`, `gpt-6.2-astra`, `gpt-6.1-terra` y `gpt-6-luna`. `xhigh` representa Extra High. El catálogo muestra `medium` como valor base de Luna y la guía recomienda empezar en High. Usa la selección nativa y ajusta según la tarea. [Esfuerzo recomendado por modelo](https://learn.chatgpt.com/docs/models#pick-a-reasoning-effort).

| Tarea | Primera elección, cuando esté disponible |
|---|---|
| Búsqueda, extracción, cambios mecánicos, documentación o pruebas sencillas | Herramientas deterministas primero. Luna con su valor recomendado si necesita un agente. |
| Recuperación de sesión, OpenSpec, backend, frontend o Rust ordinarios | Sol Medium. Terra puede aportar una revisión visual o de UX. |
| Coordinación arquitectónica, contratos, depuración o rendimiento complejos | Sol High. Reduce a Medium cuando el contrato y el plan estén claros. |
| Validación estadística, migraciones o seguridad críticas | Sol High como punto de partida. Escala a Astra o a un esfuerzo superior admitido cuando la incertidumbre o el riesgo lo justifique. |

Mantén hasta tres subagentes concurrentes. Usa las opciones nativas por agente para aplicar el modelo y el esfuerzo y pasa archivos, contrato y pruebas del cambio asignado. Los valores explícitos de lanzamiento prevalecen sobre los valores por defecto. Conserva los valores del repositorio o la sesión si ya sirven al objetivo. [Subagentes](https://learn.chatgpt.com/docs/agent-configuration/subagents) · [Configuración](https://learn.chatgpt.com/docs/config-file/config-reference).

En cada cambio resuelve primero lo que pueda comprobarse con búsquedas, compiladores, pruebas o scripts. Escala después de identificar una decisión concreta. Registra el modelo y esfuerzo efectivos junto a la evidencia cuando el cliente los exponga. Registra cuota, tokens y retrabajo solo si están disponibles. Si el cliente carece de cambio de modelo efectivo en la sesión activa, usa las opciones nativas de subagentes o conserva el modelo actual. Usa el proveedor y la sesión autenticada del usuario.
