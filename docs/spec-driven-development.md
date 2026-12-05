# Desarrollo con OpenSpec

## Instalación y actualización

La CLI oficial `@fission-ai/openspec` 2.2.0 está fijada por npm y su lockfile. Usa Node 22.20 o posterior. El esquema estándar `spec-driven` cubre propuesta, deltas, diseño y tareas. Las dependencias se expresan en las propuestas y se consultan desde el índice de reescritura. Esta combinación cubre el flujo sin mantener un esquema propio. [OpenSpec 2.2.0](https://github.com/Fission-AI/OpenSpec/releases/tag/v2.2.0) · [Referencia de la CLI](https://github.com/Fission-AI/OpenSpec/blob/v2.2.0/docs-lab/reference/cli.md).

```bash
npm ci
npm run spec:setup
npm run spec -- --version
npm run spec -- list
npm run spec:check
```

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

En **Settings → General → Pull Requests**, mantén activos **Allow merge commits** y **Allow auto-merge**. Gestiona **Automatically delete head branches** en el mismo panel. En **Settings → Rules → Rulesets** o **Branches**, exige PR y los checks `check`, `coach-bridge` y `specs` en `develop` y `master`. Activa la resolución de conversaciones y, si un colaborador puede aprobar en GitHub, la revisión obligatoria y el descarte de aprobaciones desactualizadas. Documenta en la PR el resultado de las auditorías de subagentes para que quede vinculado al commit. [Protección de ramas](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).

### Validación y coste

Ejecuta localmente las comprobaciones pertinentes antes de publicar. CI llama a los mismos comandos de producto y OpenSpec, reusa las cachés de dependencias y cancela ejecuciones sustituidas. Para PR y pushes de solo documentación Markdown, los jobs de web y del puente se omiten mediante una condición interna y OpenSpec conserva sus validaciones. Una base Git desconocida y el despacho manual ejecutan la validación completa. Los workflows de checks requeridos mantienen su entrada para cada PR. [Checks requeridos y jobs omitidos](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks).

Despacha benchmarks costosos cuando un cambio afecte al recorrido medido o exista una regresión que investigar. Reusa primero la evidencia del mismo SHA y método. Conserva los resultados sintéticos de decisión en Git y el artefacto descargable del dashboard durante 14 días. Para releases experimentales conserva las tres más recientes y los hitos protegidos. Para versiones estables conserva al menos tres y sus tags. Las cachés de compilación deben estar acotadas por plataforma, herramienta y lockfile.

## Contratos y evidencia

OpenSpec describe el comportamiento visible. El [mapa de contratos](contracts/) enlaza las definiciones ejecutables, sus pruebas y las garantías de compatibilidad. Los [ADRs](adr/) registran decisiones y consecuencias.

Introduce OpenAPI para HTTP cuando pueda compartir una fuente ejecutable con el validador del servidor o un cliente independiente. Usa JSON Schema en límites entre lenguajes y prueba consumidores reales. Si se selecciona Rust, los tipos de dominio irán detrás de la frontera elegida por el ADR, con paridad frente al contrato neutral. Conserva las migraciones versionadas y prueba tanto una instalación vacía como la actualización de datos representativos.

Para cada métrica o recomendación, prueba la unidad y granularidad, datos faltantes, límites de la ventana, población comparable y trazabilidad. Cuando se requiera inferencia, incluye tamaño de muestra e incertidumbre, y distingue comparación descriptiva y causalidad. Para ejemplos y CI usa datos sintéticos, emuladores o transportes inyectados. Registra por separado qué requiere Riot, Cloudflare o una cuenta de ChatGPT reales.

## Reanudación y medición

Empieza por [AGENTS.md](../AGENTS.md) y ejecuta `node scripts/project-status.mjs` para resumir Git, las tareas locales de OpenSpec, PR abiertas y bloqueos registrados. El comando usa una consulta acotada a GitHub si `gh` está instalado y autenticado. Con `--offline` consulta solo el estado local. Si el usuario pide continuar, selecciona el cambio conforme al [orden de trabajo vigente](rewrite-roadmap.md#orden-de-trabajo-vigente). Amplía el cambio elegido con `npm run spec -- status --change <id>` y lee la próxima tarea viable y los ADR vinculados. [Instalar GitHub CLI](https://cli.github.com/) · [Autenticación de GitHub CLI](https://cli.github.com/manual/gh_auth_login).

Al cerrar una sesión, deja junto a la tarea su ID, rama o SHA, resultado, entorno y comando o enlace a la evidencia, y la próxima acción concreta. Marca las tareas que tengan evidencia y deja commits pequeños de tu alcance cuando Git lo permita. Si verificaste un árbol con cambios locales, identifica la base y los archivos comprobados y conserva un commit, parche o snapshot recuperable que respete las ediciones ajenas. Usa una huella para comprobar que la copia coincide con el contenido verificado.

Al retomar, compara la superficie comprobada, los datos de prueba y el entorno relevante con los del cierre. Reutiliza el resultado cuando sigan siendo equivalentes y vuelve a comprobar lo que haya cambiado. Si un impedimento bloquea el avance, regístralo junto a la tarea con `- **Bloqueo.**` e indica qué falta para retomar. Retira la entrada al resolverlo.

Deja que auto-merge espere en GitHub y adelanta tareas independientes. Si una tarea depende del resultado, en el Dev Container usa `timeout 5m gh run watch <id> --exit-status`. Si falla CI, `gh run view <id> --log-failed` recupera los fallos. Si vence el tiempo, registra el run y el SHA en el cambio. Aplica la misma estrategia de espera acotada a compilaciones largas y revisiones delegadas.

En la revisión de cada cambio, extrae de Git y CI el tiempo transcurrido, fallos de checks útiles y archivos con conflictos. Cuando el entorno los exponga, añade en la conversación de revisión los tokens de la tarea, reanálisis evitado y motivos de rechazo. Deja los valores desconocidos como desconocidos. Compara los primeros cinco cambios por tarea o escenario verificado, junto al tiempo dedicado a mantener specs. Retira pasos si el coste reiterado supera los errores o el retrabajo que detectan.
