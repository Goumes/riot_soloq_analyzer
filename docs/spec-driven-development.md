# Desarrollo con OpenSpec

## Instalación y actualización

La CLI oficial `@fission-ai/openspec` 2.2.0 está fijada por npm y su lockfile. Usa Node 22.20 o posterior. El esquema estándar `spec-driven` cubre propuesta, deltas, diseño y tareas. Las dependencias se expresan en las propuestas y se consultan desde el índice de reescritura. Esta combinación cubre el flujo sin mantener un esquema propio. [OpenSpec 2.2.0](https://github.com/Fission-AI/OpenSpec/releases/tag/v2.2.0) · [Referencia de la CLI](https://github.com/Fission-AI/OpenSpec/blob/v2.2.0/docs-lab/reference/cli.md).

```bash
npm run prepare:local -- plan
npm run prepare:local -- plan --apply
npm run spec -- --version
npm run spec -- list
npm run spec:check
```

El diagnóstico devuelve 1 si falta algo. Añade `--apply` para preparar la superficie. `plan` comprueba la instalación contra los lockfiles, las skills generadas y la publicación. `web` añade dependencias web y aplica migraciones locales. `npm run setup` y el contenedor usan este último modo. `bridge` añade el entorno Python 3.12 del Coach y `windows` añade a web el diagnóstico de Windows x64 y Rust MSVC. Verifica WebView2 y las herramientas nativas según la [guía de escritorio](desktop-local.md). GitHub CLI es opcional.

- Ante discrepancias del manifiesto revisa el lockfile antes de reinstalar con `npm ci` en la carpeta correspondiente. Conserva las personalizaciones fuera de las copias generadas en `.agents/skills`. Para regenerar usa `npm run spec:setup`. Si falta Python instala 3.12 antes de preparar el puente o el escáner.
- Si falta Gitleaks restablece acceso a la publicación oficial y repite `npm run repo:setup`. Si falla la huella detén la instalación y revisa la versión fijada. Integra los hooks personalizados con los comandos de `.githooks` antes de cambiar la configuración compartida. Comprueba `npm run repo:check` antes de publicar. Puedes consultar el plan sin instalarlos.

`spec:setup` ejecuta el `init` oficial para Codex con alcance de proyecto y perfil Core y después instala las skills locales versionadas desde `skills/`. Las copias de ejecución viven en `.agents/skills/`, que se excluye de Git igual que las demás configuraciones del agente. El devcontainer prepara ambos conjuntos automáticamente. En otra terminal, añade `node_modules/.bin` al PATH antes de arrancar Codex si quieres que las skills invoquen `openspec` directamente. También puedes usar la CLI fijada con `npm run spec -- <comando>`. [Agent Skills en Codex](https://learn.chatgpt.com/docs/build-skills).

Para actualizar, revisa la publicación oficial, ejecuta `npm install --save-dev --save-exact @fission-ai/openspec@X.Y.Z`, `npm run spec -- update` y `npm run spec:check`. En una copia sin skills instaladas, ejecuta primero `npm run spec:setup`. Revisa los cambios del lockfile y comprueba la instalación desde un clon limpio. GitHub instala solo la CLI del lockfile para validar.

## De requisito a código

1. Explora con `$openspec` e identifica los requisitos afectados. Elige un cambio existente o prepara uno con `$openspec-propose`. Abre su `proposal.md` para conocer las dependencias, `design.md` para decisiones y `tasks.md` para el trabajo verificable.
2. Antes de aplicar, revisa sus escenarios y los contratos compartidos. Elige pruebas de dominio, contrato, migración o navegador según el punto de entrada. Las comprobaciones de estructura corren aparte con `npm run spec:check`. Distingue los escenarios probados de los pendientes de infraestructura o datos.
3. Aplica con `$openspec-apply-change`. Usa las puertas de salida de la propuesta como criterio de revisión. Para verificar con la skill oficial, activa `verify` con `npm run spec -- config profile` y ejecuta `npm run spec -- update`. El router Core también incluye las instrucciones oficiales de verificación para cuando esa skill opcional no esté instalada.
4. Para cerrar, comprueba los resultados, resuelve desviaciones y archiva con `$openspec-archive-change` o `npm run spec -- archive <id>`. Revisa los deltas incorporados al spec principal y completa `Purpose` si OpenSpec ha creado una capacidad. La CI ejecuta `validate --all --strict` y `validate --archived --strict`. El segundo detecta tareas pendientes en el archivo. Los checks web y Python verifican el comportamiento ejecutable.

En cambios puramente editoriales o refactors sin efectos observables, registra el motivo y ejecuta las pruebas pertinentes sin abrir un delta. Si cambia un límite, un resultado, la persistencia o la forma de una interfaz compartida, tramítalo como cambio OpenSpec.

## Coordinación entre agentes

El agente principal elige cambios con dependencias satisfechas y lleva la exploración, planificación, implementación, GitHub y CI. Mantén un responsable por componente o contrato. Reúne primero la evidencia con herramientas deterministas. Si resulta insuficiente para una revisión independiente imprescindible o una comprobación especializada que pueda cambiar una decisión relevante, da prioridad a un revisor humano disponible que cubra el criterio. Si hace falta un subagente, dale una pregunta concreta, los archivos, el criterio de aceptación y la evidencia reunida. Evita encargos anidados. El agente principal conserva la decisión y verifica sus resultados. [Selección de modelos y esfuerzo](codex-models.md).

Usa `master` como rama estable y `develop` para integración. Crea ramas `feature/`, `fix/`, `refactor/` o `experiment/` desde una referencia recuperable de integración. Reserva `release/` para estabilización y `hotfix/` para urgencias desde la estable. Vincula rama, commits y PR al ID de OpenSpec y registra en la PR el alcance de cualquier commit preexistente. Usa commits pequeños con un mensaje convencional y evita reescrituras destructivas. Integra por PR tras verificaciones y revisión. Promueve candidatos estabilizados a `master`, etiqueta cada versión estable y reintegra sus correcciones en `develop`. GitHub administra la eliminación de ramas integradas mediante la configuración del repositorio.

Usa un worktree cuando haya ediciones o pruebas aisladas. Desde una base recuperable, `git worktree add ../soloq-<id> -b feature/<id> <ref-base>` crea el árbol de trabajo. Si la base necesaria contiene ediciones ajenas sin commit, coordina ámbitos disjuntos en el árbol compartido o acuerda primero una base recuperable. Evita compartir puertos, bases de prueba o artefactos de build entre worktrees. [Worktrees en Codex](https://learn.chatgpt.com/docs/environments/git-worktrees).

Los agentes devuelven el diff o commit, los escenarios comprobados y los riesgos relevantes. El coordinador integra en orden de dependencia, revisa primero los contratos y vuelve a ejecutar los checks sobre el conjunto integrado. Si dos propuestas cambian el mismo requisito, designa un propietario del delta y rebasa el otro cambio sobre la decisión integrada.

## Revisión de pull requests

Para cambios triviales, autorrevisa y ejecuta los checks dirigidos. Para cambios funcionales, conserva una revisión independiente de solo lectura y aplica los criterios de [coordinación entre agentes](#coordinación-entre-agentes) para elegir revisor. En cambios críticos, añade los perfiles pertinentes según el riesgo (seguridad, datos, analítica, accesibilidad o rendimiento, entre otros). Antes de la release estable, revisa el conjunto desde la anterior usando las evidencias acumuladas.

Entrega al revisor el diff, los contratos, requisitos de aceptación y evidencia reproducible. Pídele hallazgos con gravedad, impacto y referencias. El coordinador contrasta, corrige y vuelve a comprobar los problemas confirmados. Distingue bloqueantes, errores relevantes, mejoras opcionales y preferencias. Registra en la PR qué se auditó, los hallazgos confirmados, las correcciones y checks del SHA candidato. Los bloqueantes abiertos impiden la integración.

Activa el auto-merge nativo para el SHA auditado una vez resueltos los hallazgos. Desde GitHub usa **Enable auto-merge** o, con la CLI autenticada, `gh pr merge "$PR" --auto --merge --match-head-commit "$SHA"`. Con los requisitos satisfechos, la CLI puede integrar inmediatamente. Si vas a publicar una corrección con el auto-merge ya activo, desactívalo primero con `gh pr merge "$PR" --disable-auto`. Revisa el nuevo SHA antes de volver a activarlo. [Auto-merge en GitHub](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/automatically-merging-a-pull-request) · [Referencia de gh pr merge](https://cli.github.com/manual/gh_pr_merge).

Los rulesets activos de `develop` y `master` exigen PR, resolución de conversaciones y los checks `soloq-ci` y `specs` de GitHub Actions con base actualizada. La prueba observó el bloqueo por fallo, la espera de auto-merge y el bloqueo por avance de base. GitHub tiene activos los merge commits, el auto-merge y el borrado nativo de ramas integradas. Si un colaborador puede aprobar en GitHub, aplica la revisión obligatoria y el descarte de aprobaciones desactualizadas. Registra la auditoría independiente en la PR con el SHA revisado. [Prueba de los rulesets](../openspec/changes/archive/2026-12-18-streamline-desktop-delivery/evidence/strict-base.md).

### Validación y coste

Los workflows se ejecutan en cada PR. `specs` siempre comprueba OpenSpec. `soloq-ci` valida el resultado de los jobs de producto y puente. Solo acepta omisiones previstas por una clasificación satisfactoria. Si la base de Git es desconocida o el despacho es manual, se ejecuta la batería ordinaria completa. Un fallo del clasificador impide aprobar el check. La concurrencia por workflow y referencia cancela revisiones sustituidas. La validación por push conserva evidencia del SHA integrado en las ramas permanentes y usa la misma selección por superficie. [Checks requeridos y jobs omitidos](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks).

| Superficie | Comprobaciones además de `specs` |
|---|---|
| Markdown de documentación y OpenSpec con metadatos declarativos válidos | `soloq-ci` comprueba la omisión de las baterías especializadas. |
| Pruebas unitarias TypeScript sin cambios de fixtures compartidas | `npm run check:core`. |
| Interfaz, recursos o E2E | Base Node, una build y Playwright en Chromium. |
| Dominio analítico, fixtures compartidas o runner de presupuestos | Base Node, build, E2E y las comprobaciones sintéticas de presupuestos de analítica y almacenamiento. Los contratos del Coach siguen la fila de contratos compartidos. |
| Puente Python, sus pruebas o `pyproject.toml` | Instalar con Python 3.12 y ejecutar `python -m unittest discover -s tests`. |
| Contratos compartidos, servicio local, migraciones, lockfiles, configuración de CI o ruta desconocida | Batería ordinaria completa. El ensayo de Worker en seco verifica el artefacto compatible con el runtime actual y se ejecuta sin desplegar. |
| Host nativo o ciclo de procesos Windows | Ensayo nativo reutilizable sobre el SHA candidato, evaluado por `soloq-ci`. |
| Empaquetado o dependencias declaradas del instalador | Ensayo nativo y ensayo del instalador sintético, ambos evaluados por `soloq-ci`. |

Una base desconocida activa también los dos ensayos Windows. El despacho directo conserva las variantes de comparación, el benchmark del dashboard y los artefactos del candidato. El piloto de rango sigue su workflow de laboratorio.

Usa `npm run plan -- <SHA-base> [SHA-candidato]` con Bash y SHA completos. Sin candidato suma índice, árbol y archivos nuevos. Con candidato compara solo commits. Los renombres aportan ambos lados. Solo se eximen metadatos `.openspec.yaml` directamente bajo un cambio o su archivo con esquema spec-driven, fecha ISO y skip_specs booleano opcional en el orden generado. Las demás formas siguen la vía conservadora.

Ejecuta `npm run quality -- <SHA-base>` sobre el commit en una copia limpia. En CI, `check` aplica Prettier a las entradas modificadas de la matriz web y `specs` contrasta manifiestos, lockfiles npm y licencias declaradas. Ante errores formatea solo los archivos indicados con Prettier de web. Para licencias sin identificar o cambios de Cargo o Python, revisa las dependencias, procedencia, licencias y obligaciones con un revisor independiente. Documenta el resultado, ruta exacta, responsable y excepciones en `docs/dependency-reviews/<sha256-del-archivo>.md`. El control automático confirma la ruta y la huella. La revisión de contenido y el dictamen del paquete corresponden al revisor y al hito. Sin base fiable, `scripts/quality-baseline.json` reconoce únicamente las huellas heredadas de formato y de entradas Cargo y Python. Retira cada excepción al normalizarla.

En una revisión ya confirmada, si necesitas a la vez el resumen y la primera validación, aprovecha el resumen incluido en `spec:check`. Puedes ejecutar en paralelo el selector de CI en el mismo checkout estable. Conserva los dos resultados.

```bash
bash scripts/ci-product-changed.sh "$(git rev-parse origin/develop)" &
selector=$!
spec_result=0
npm run spec:check || spec_result=$?
wait "$selector" && test "$spec_result" -eq 0
```

Para reproducir el selector, coloca `HEAD` en la revisión candidata y ejecuta `bash scripts/ci-product-changed.sh <SHA-base>` con el SHA completo. La base Node usa `npm run check:core` tras instalar dependencias y preparar el escáner. Los E2E y el ensayo de Worker en seco reutilizan una build. La [guía local de escritorio](desktop-local.md) reúne los comandos del lanzador y diferencia el prototipo del instalador de producto.

Despacha benchmarks de rendimiento cuando cambie el recorrido medido, se investigue una regresión o se acepte un hito. Reutiliza evidencia del mismo SHA y método. Los informes y pilotos temporales caducan a los 14 días. Conserva de forma duradera la evidencia referenciada por decisiones, todos los instaladores estables, los hitos protegidos y los tags. Las cachés existentes npm, pip y Rust se delimitan por herramienta, dependencias y plataforma cuando corresponda.

## Contratos y evidencia

OpenSpec describe el comportamiento visible. El [mapa de contratos](contracts/) enlaza las definiciones ejecutables, sus pruebas y las garantías de compatibilidad. Los [ADRs](adr/) registran decisiones y consecuencias.

Introduce OpenAPI para HTTP cuando pueda compartir una fuente ejecutable con el validador del servidor o un cliente independiente. Usa JSON Schema en límites entre lenguajes y prueba consumidores reales. Si se selecciona Rust, los tipos de dominio irán detrás de la frontera elegida por el ADR, con paridad frente al contrato neutral. Conserva las migraciones versionadas y prueba tanto una instalación vacía como la actualización de datos representativos.

Para cada métrica o recomendación, prueba la unidad y granularidad, datos faltantes, límites de la ventana, población comparable y trazabilidad. Cuando se requiera inferencia, incluye tamaño de muestra e incertidumbre, y distingue comparación descriptiva y causalidad. Para ejemplos y CI usa datos sintéticos, emuladores o transportes inyectados. Registra por separado qué requiere Riot, Cloudflare o una cuenta de ChatGPT reales.

## Reanudación y medición

Antes de empezar o reanudar el trabajo y después de cada integración en `develop`, actualiza la base local para incorporar las PR que hayan entrado desde la última sesión. Consulta [AGENTS.md](../AGENTS.md) y sigue estos pasos antes de elegir una tarea o crear una rama.

1. Revisa `git status --short --branch`, `git worktree list` y `git remote -v`. Identifica el remoto de GitHub del proyecto. Los comandos siguientes suponen que es `origin`.
2. Ejecuta `git fetch origin develop`. En el árbol donde esté activa `develop`, ejecuta `git merge --ff-only origin/develop`. Si estás en otra rama limpia y ningún árbol tiene activa `develop`, usa `git switch develop` antes del avance y vuelve después a tu rama. Si hay trabajo local, consérvalo y utiliza un árbol separado para actualizar la base cuando sea posible.
3. Comprueba que `git rev-parse develop` y `git rev-parse origin/develop` coinciden. Al retomar una rama existente, revisa las diferencias con la base actualizada y comprueba si la PR ya se integró antes de continuar. Si falla la red o las ramas divergen, informa de la situación, protege los commits locales y evita cualquier avance forzado.

Con la base actualizada, ejecuta `node scripts/project-status.mjs` para resumir Git, las tareas locales de OpenSpec, PR abiertas y bloqueos registrados. El comando usa una consulta acotada a GitHub si `gh` está instalado y autenticado. Con `--offline` consulta solo el estado local. Si el usuario pide continuar, selecciona el cambio conforme al [orden de trabajo vigente](rewrite-roadmap.md#orden-de-trabajo-vigente). Amplía el cambio elegido con `npm run spec -- status --change <id>` y lee la próxima tarea viable y los ADR vinculados. [Instalar GitHub CLI](https://cli.github.com/) · [Autenticación de GitHub CLI](https://cli.github.com/manual/gh_auth_login).

Edita el orden solo en la tabla del roadmap. Cada cambio activo ocupa una fila con prioridad numérica única o Diferido. En Tras, `—` indica ausencia de predecesor activo y un número exige el archivo de esa prioridad. `1.1←1:1.2` exige para la tarea 1.1 la tarea 1.2 de prioridad 1. Separa aristas con coma y espacio. Usa tareas `- [ ] 1.1 texto` y `- **Bloqueo.** 1.1 motivo` para bloquear una sola. Al archivar, retira la fila y sus referencias satisfechas, conserva números estables y ejecuta `npm run spec:check`. Confirma las condiciones cualitativas de entrada antes de implementar. Compara los SHA de base y candidato de la PR con los auditados. Si cambia alguno, vuelve a calcular el plan y exige los checks vigentes.

Al recibir una petición de continuar, usa el cambio OpenSpec completo como unidad de trabajo. Recorre todas sus tareas y subtareas viables y actualiza la evidencia al terminar cada una. Da el cambio por cerrado cuando todas tengan evidencia, el archivo y los deltas hayan pasado las comprobaciones y la PR de cierre esté integrada. Verifica el SHA integrado y el estado de OpenSpec en la rama de destino. Una pausa explícita mantiene abiertas sus dependencias. Completa e integra el trabajo independiente del mismo cambio y deja junto a cada bloqueo qué permite reanudarlo. Al cerrar el cambio completo, detente para revisar con el usuario qué sigue.

Al retomar, compara la superficie comprobada, los datos de prueba y el entorno relevante con los del cierre. Reutiliza el resultado cuando sigan siendo equivalentes y vuelve a comprobar lo que haya cambiado. Si un impedimento bloquea el avance, regístralo junto a la tarea con `- **Bloqueo.**` e indica qué falta para retomar. Retira la entrada al resolverlo.

Deja que auto-merge espere en GitHub y adelanta tareas independientes. Si una tarea depende del resultado, en el Dev Container usa `timeout 5m gh run watch <id> --exit-status` con GitHub CLI autenticada. También puedes abrir el run directamente desde la PR o desde Actions. Para fallos con jobs, consulta el paso fallido o usa `gh run view <id> --log-failed`. Si el run termina en `startup_failure` sin jobs, revisa el resumen y las anotaciones del run. Si vence la espera o falta un diagnóstico, registra el enlace, el SHA y la condición pendiente en el cambio. Aplica la misma estrategia de espera acotada a compilaciones largas y revisiones delegadas.

En la revisión de cada cambio, extrae de Git y CI el tiempo transcurrido, fallos de checks útiles y archivos con conflictos. Cuando el entorno los exponga, añade en la conversación de revisión los tokens de la tarea, reanálisis evitado y motivos de rechazo. Deja los valores desconocidos como desconocidos. Compara los primeros cinco cambios por tarea o escenario verificado, junto al tiempo dedicado a mantener specs. Retira pasos si el coste reiterado supera los errores o el retrabajo que detectan.

## Relevo entre chats

Mantén un único punto de reanudación vigente al principio de `openspec/changes/<id>/tasks.md`. Si el trabajo queda fuera de OpenSpec, usa el documento de seguimiento correspondiente. Al archivar, deja la evidencia final en el archivo del cambio. Actualiza el resumen cuando cambie el estado y enlaza la evidencia detallada para evitar instrucciones contradictorias.

Antes de cada entrega, pausa, bloqueo o solicitud de prueba, comprueba los datos aplicables.

1. **Estado.** Identifica el objetivo, el cambio y la tarea, el resultado alcanzado, las tareas abiertas y los criterios pendientes. Marca solo lo que tenga evidencia.
2. **Código.** Indica la rama, el árbol de trabajo, la base y el SHA de implementación. Distingue lo local, publicado e integrado. Identifica los archivos clave, las ediciones ajenas que deben preservarse y cualquier restricción de publicación o integración.
3. **Decisiones.** Registra el motivo de las decisiones, las preferencias y correcciones del usuario, los límites conocidos y las alternativas descartadas. Actualiza diseño, especificaciones, ADR o guía de pruebas cuando corresponda.
4. **Verificación.** Anota el SHA probado, entorno, comandos, resultados y enlaces a PR y ejecuciones. Distingue simulaciones, pruebas reales y validación del paquete. Indica qué confirmó el usuario y qué pruebas no hace falta repetir salvo regresión.
5. **Continuación.** Deja la primera acción concreta y su resultado esperado. Si hay una dependencia, explica qué la resuelve. Para operaciones pendientes, registra el identificador, el SHA y cómo consultar el resultado. Si esperas una respuesta o prueba del usuario, conserva los pasos exactos y lo que falta confirmar.

Guarda commits recuperables de tu alcance cuando Git lo permita. Si quedan cambios sin confirmar, identifica la base y los archivos verificados y conserva un parche o una copia recuperable con su huella, respetando las ediciones ajenas. Si una herramienta local es imprescindible, documenta cómo obtenerla o reproducir la comprobación desde un clon limpio. Excluye secretos y datos personales.

Antes de responder, lee el relevo como si no tuvieras acceso al chat anterior. Contrasta los datos con el estado real y corrige cualquier diferencia. Si el trabajo está terminado, indica dónde quedó integrado y qué queda pendiente, si procede.
