## 1. Contrato y persistencia

- [x] 1.1 Añadir el inventario versionado de fuentes al contrato de contexto y a las respuestas de herramientas. Probar restauración de instantáneas nuevas y anteriores.
- [x] 1.2 Validar las referencias contra el turno y el perfil con fixtures de fuente correcta, fabricada, externa a la cuenta y corregida después.

## 2. Presentación

- [x] 2.1 Mostrar fuente, unidad, cobertura y vigencia desde el chat. Verificar el recorrido de navegador que abre los datos del indicador citado y un registro histórico.

## Evidencia

- Los fixtures de servidor verifican el catálogo inicial, dos lotes de herramientas concurrentes y la restauración de instantáneas actuales y anteriores. Comprueban la definición, unidad, fechas y tamaños de dos muestras. Las citas de otro turno o perfil, las inventadas y los eventos omitidos por una herramienta quedan sin respaldo verificable.
- La corrección de una cronología mantiene los valores y la versión recibidos por el turno. La migración 0006 añade un campo con valor vacío a instantáneas anteriores y los lotes de herramientas se confirman con el turno activo.
- Chromium aprobó los siete escenarios de `e2e/coach-chat.spec.ts`. El caso nuevo restaura una copia en D1, comprueba el rechazo de una referencia inventada, abre el indicador con unidad y dos muestras y muestra el evento en su minuto histórico junto al aviso de corrección posterior.
- La versión final aprobó 241 pruebas web, cinco comprobaciones del repositorio con ejecución autorizada de Git, `typecheck`, `lint` y `build`.
- El contrato y su verificación de servidor se delegaron mediante el lanzador nativo de Codex a `gpt-6.2-sol` con esfuerzo `high`. La revisión, el visor y la integración se hicieron en la sesión principal.
