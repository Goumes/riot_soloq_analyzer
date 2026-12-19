## Context

El Worker autentica identidades alojadas y autoriza perfiles, mientras el puente local tiene su propio canal de confianza. Las operaciones pueden acceder a datos de varias categorías y las respuestas de error atraviesan la misma frontera.

## Goals

Comprobar el aislamiento de cada ruta privada, la ausencia de secretos en datos y registros de aplicación, y la validación del puente local.

## Decisions

- Mantener una matriz de identidad, perfil, mutación y recurso. Verificarla mediante usuarios de prueba y acceso a perfiles, partidas, cargas, conversaciones, exportación y excepciones representativas. Confirmar que identidad autorizada y selector de perfil se comprueban antes de cada acceso privado.
- Ejercitar las condiciones del puente mediante solicitudes sintéticas de proceso local. Asegurar la correlación de callback, perfil, conversación y turno, y verificar que entregas repetidas no cambian dos veces el resultado.
- Registrar como evidencia local la matriz del Worker y los callbacks, incluidos identificadores ausentes y cruzados. La integración Tauri conserva la responsabilidad sobre origen nativo, permisos y supervisión de procesos.
- Solo si se ofrecen perfiles alojados, abrir un cambio separado para preparar un ensayo alojado con dos cuentas de prueba y credenciales sintéticas administradas desde el proveedor. Registrar la evidencia de infraestructura local en CI y ejecutar el ensayo remoto únicamente en un entorno autorizado de forma específica.

## Risks / Trade-offs

Las cuentas de prueba alojadas requieren configuración externa y autorización. La evidencia local queda disponible durante ese trámite. El ensayo remoto debe usar datos descartables y una revisión de exposición previa.
