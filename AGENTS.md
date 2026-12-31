# SoloQ Lab

SoloQ Lab convierte partidas de League of Legends en evidencia para que un jugador entienda su progreso y elija qué entrenar. Protege el aislamiento entre jugadores, distingue datos ausentes de ceros válidos y limita las conclusiones a la evidencia disponible. El primer destino es Windows x64 para uso privado. Tauri y WebView2 alojan React y TypeScript compartidos. Cada instalación será autoridad para sus perfiles. El runtime y el almacén persistente se deciden con la comparación Windows registrada en OpenSpec.

## Mapa del repositorio

- [Visión de producto](docs/product/vision.md), [secuencia de reescritura](docs/rewrite-roadmap.md), [especificaciones vigentes](openspec/specs/) y [cambios OpenSpec](openspec/changes/).
- [Arquitectura de escritorio y web](docs/architecture.md), [auditoría de partida](docs/audit/README.md) y [decisiones arquitectónicas](docs/adr/).
- [Cumplimiento de la visión](docs/audit/strategic-vision.md) y [evidencia OpenSpec](docs/audit/openspec-inventory.md) vinculan requisitos, pruebas, commits y límites.
- `web/lib/domain/` contiene cálculos y modelos, `web/lib/server/` integra servicios y persistencia y `web/components/soloq/` presenta los datos. `coach_bridge/` ejecuta la integración local con Codex.
- [Desarrollo con OpenSpec](docs/spec-driven-development.md) reúne la instalación, coordinación, criterios de aceptación y continuidad. Las skills propias se mantienen en `skills/`.

## Autorización de GitHub para Codex

El responsable autoriza de forma permanente a Codex a crear ramas y commits, publicar ramas de trabajo en [Goumes/riot_soloq_analyzer](https://github.com/Goumes/riot_soloq_analyzer), abrir y gestionar PR, consultar y ejecutar GitHub Actions e integrar por PR en `develop`. Aplica esta autorización a las tareas solicitadas sin volver a pedir confirmación para cada operación. Antes de publicar, comprueba con `git remote get-url --push --all origin` que el único destino es ese repositorio y revisa los commits que vas a enviar.

Mantén las validaciones, la revisión independiente cuando corresponda, los checks y las dependencias del roadmap. Si se autoriza adelantar trabajo sin integrarlo, publica la rama y abre la PR en borrador sin activar auto-merge. Quedan fuera de esta autorización otros destinos, los envíos forzados, la integración en `master`, los cambios de protección y la publicación de secretos o datos personales. Si el entorno bloquea una acción, comunica el motivo y conserva el progreso local.

## Continuidad entre chats

Antes de dar por terminado un bloque de trabajo, entregar un avance parcial, pausar, quedar bloqueado, pedir una prueba al usuario o cerrar la sesión, actualiza el [punto de reanudación](docs/spec-driven-development.md#relevo-entre-chats). Hazlo aunque el usuario no lo pida y aunque no quede ninguna operación en curso. Al retomar, léelo y contrástalo con Git, OpenSpec y GitHub antes de repetir trabajo.

Comprueba que otro chat pueda continuar solo con el repositorio. Debe poder localizar el código, entender las decisiones y preferencias vigentes, distinguir lo verificado de lo pendiente y ejecutar el siguiente paso. Si falta información, completa el registro antes de responder. No guardes secretos ni datos personales.

## Trabajo

1. Antes de empezar o retomar cualquier tarea, revisa `git status --short --branch` y actualiza siempre la rama local `develop` desde GitHub por avance rápido. Repite la actualización tras cada PR integrada en `develop`. Conserva las ediciones locales y sigue el [procedimiento de reanudación](docs/spec-driven-development.md#reanudación-y-medición). Con la base actualizada, ejecuta `npm run spec -- list`. Si el usuario pide continuar con la siguiente tarea planeada o en curso, aplica el [orden de trabajo vigente](docs/rewrite-roadmap.md#orden-de-trabajo-vigente). Abre el cambio elegido con `npm run spec -- status --change <id>` y lee su alcance, la siguiente tarea viable y las decisiones aplicables.
2. Usa `$openspec` para explorar y proponer modificaciones de comportamiento o de contrato. Alinea propuesta, delta, diseño, tareas y dependencias antes de aplicar. Los cambios puramente tipográficos o internos sin efectos observables pueden ir directamente a revisión y a las pruebas pertinentes.
3. Usa `$openspec-apply-change` para implementar. Verifica los escenarios con pruebas y revisa de forma independiente cuando haya cambios de contrato, seguridad, migraciones o riesgo de regresión. Actualiza el plan de forma explícita si cambia la decisión.
4. Archiva con OpenSpec cuando todas las tareas tengan evidencia e incorpora sus deltas. Ejecuta `npm run spec:check` junto a las pruebas afectadas. Conserva las tareas abiertas y los bloqueos en el cambio, con commits recuperables de tu alcance cuando Git lo permita.

Una petición de continuar según el roadmap, OpenSpec y el repositorio autoriza retomar el cambio vigente y llevarlo de principio a fin. Completa todas las tareas y subtareas del cambio, actualiza OpenSpec a medida que haya evidencia, valida, abre la PR y sigue los checks hasta verificar el merge. Si la implementación se integra en varias PR, continúa hasta incorporar los deltas y el archivo de OpenSpec mediante PR y confirmar el estado integrado. Detente entonces para revisar qué cambio sigue con el usuario. Ante una pausa explícita o una dependencia externa, conserva las tareas afectadas abiertas, adelanta lo independiente del mismo cambio y deja registrada la condición exacta de reanudación. Una PR parcial acredita su propio alcance y el cambio sigue abierto.

Abre ramas de trabajo y aplica la [política de integración y revisión independiente](docs/spec-driven-development.md#revisión-de-pull-requests). El roadmap fija las dependencias, puertas de escritorio y trabajo diferido. Usa el SHA y el entorno de cada prueba al acreditar un requisito. Trata Miniflare/D1 local como opción de runtime, el D1 alojado como prototipo diferido y R2 como dependencia de recuperación de objetos legados.

Respeta los cambios preexistentes y los límites de edición acordados. Coordina un único responsable por contrato compartido. Usa worktrees para cambios paralelos que necesiten ejecución o integración independiente. Guarda claves y datos reales fuera de Git según [las reglas de seguridad](docs/repository-security.md).

Prioriza la eficiencia de cuota. El agente principal lleva la exploración, planificación, implementación, GitHub y CI. Agrupa llamadas, acota su salida y usa scripts para las comprobaciones deterministas. Si esas comprobaciones son insuficientes, recurre a un subagente solo para una revisión independiente imprescindible o una comprobación especializada que pueda cambiar una decisión relevante. Da prioridad a una revisión humana disponible que cubra el criterio y evita la delegación anidada. Ajusta el esfuerzo al riesgo y conserva en OpenSpec o ADRs las decisiones que permitan retomar el trabajo. Consulta la [selección de modelos en Codex](docs/codex-models.md) si trabajas en ese cliente.

La verificación habitual de web es `npm run typecheck`, `npm run lint` y `npm test`. Prepara el escáner con `npm run repo:setup` en cada clon. Ejecuta `npm run build` antes de `npm run test:e2e`. Para el puente, instala el paquete con Python 3.12 y ejecuta `python -m unittest discover -s tests`. Los checks de GitHub reúnen las comprobaciones del producto y de OpenSpec.

## Pruebas locales en Windows

Conserva `.tools/SoloQ.cmd` y su entorno local. El lanzador espera Node.js x64 22.20 o posterior en `.tools/soloq-windows/node.exe` y el host de Windows en `desktop/target/x86_64-pc-windows-msvc/release`. Para iterar con el usuario, reutiliza el ejecutable compatible de Tauri. Si cambia la web, ejecuta `npm run build` en el clon que abre Windows y comprueba `web/dist/client/index.html` y `web/dist/server/index.js`. Los módulos de escritorio en JavaScript y el puente Python se leen del clon al arrancar. Revisa las dependencias si cambian.

Indica al usuario que cierre SoloQ y vuelva a abrir `.\.tools\SoloQ.cmd`. El lanzador usa el perfil persistente del candidato. Evita generar otro ejecutable o ZIP en cada iteración. Prepara una compilación Windows cuando cambie el host nativo, falte un binario compatible o se necesite validar el artefacto exacto. Distingue la prueba local de la validación del paquete en cualquier registro de evidencia.

## Operaciones largas y continuidad

- Resume Git, OpenSpec, PR y bloqueos con `node scripts/project-status.mjs`. Usa `--offline` para el estado local. Reserva la consulta remota y la espera para integraciones que las necesiten.
- Valida localmente antes de publicar. Usa auto-merge nativo tras auditar el SHA candidato y satisfacer los checks requeridos. La configuración nativa del repositorio gestiona la eliminación de ramas.
- Usa benchmarks sintéticos reproducibles y conserva su entorno, commit, muestras y huellas. Ejecuta compilaciones Windows y benchmarks costosos cuando cambie la superficie que miden o se prepare un hito publicable.
- Agrupa la espera de compilaciones, pruebas y CI en una operación bloqueante o monitor en segundo plano que devuelva el estado final. Para GitHub Actions usa [GitHub CLI autenticada](docs/spec-driven-development.md#reanudación-y-medición) o concentra las consultas y la espera en un solo monitor. Evita sondeos que requieran una intervención del agente por muestra.
- Durante la espera, adelanta tareas independientes del mismo alcance. Reutiliza decisiones, benchmarks y evidencia válidos para el SHA y consulta solo los pasos y el tramo de log que expliquen el fallo.
- Si una operación sigue pendiente y no puedes mantener la espera, registra rama, commit, ID o enlace, comprobación pendiente y cómo retomarla en el cambio OpenSpec. Marca la tarea cuando exista evidencia del resultado.
