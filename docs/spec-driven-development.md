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

El coordinador elige cambios con dependencias satisfechas, conserva la visión de arquitectura y asigna un responsable por componente o contrato. Cada asignación incluye ID de cambio, tareas seleccionadas, archivos editables, especificaciones concretas, entradas y salidas, criterio de aceptación y verificación. La investigación y la revisión pueden ejecutarse en paralelo con permisos de lectura. [Subagentes de Codex](https://learn.chatgpt.com/docs/agent-configuration/subagents).

Usa `main` como rama estable y `develop` para integración. Crea ramas `feature/`, `fix/`, `refactor/` o `experiment/` desde una referencia recuperable de integración. Reserva `release/` para estabilización y `hotfix/` para urgencias desde la estable. Vincula rama, commits y PR al ID de OpenSpec y registra en la PR el alcance de cualquier commit preexistente. Usa commits pequeños con un mensaje convencional y evita reescrituras destructivas. Integra por PR tras verificaciones y revisión. Promueve candidatos estabilizados a `main`, etiqueta cada versión estable y reintegra sus correcciones en `develop`. Limpia ramas de trabajo integradas cuando su historia esté preservada.

Usa un worktree cuando haya ediciones o pruebas aisladas. Desde una base recuperable, `git worktree add ../soloq-<id> -b feature/<id> <ref-base>` crea el árbol de trabajo. Si la base necesaria contiene ediciones ajenas sin commit, coordina ámbitos disjuntos en el árbol compartido o acuerda primero una base recuperable. Evita compartir puertos, bases de prueba o artefactos de build entre worktrees. [Worktrees en Codex](https://learn.chatgpt.com/docs/environments/git-worktrees).

Los agentes devuelven el diff o commit, los escenarios comprobados y los riesgos relevantes. El coordinador integra en orden de dependencia, revisa primero los contratos y vuelve a ejecutar los checks sobre el conjunto integrado. Si dos propuestas cambian el mismo requisito, designa un propietario del delta y rebasa el otro cambio sobre la decisión integrada.

## Revisión de pull requests

Para cambios triviales, autorrevisa y ejecuta los checks dirigidos. Para cambios funcionales, delega una revisión independiente de solo lectura. En cambios críticos, añade los perfiles pertinentes según el riesgo (seguridad, datos, analítica, accesibilidad o rendimiento, entre otros). Antes de la release estable, revisa el conjunto desde la anterior usando las evidencias acumuladas. Aplica la [selección de modelos y esfuerzo](codex-models.md).

Entrega al revisor el diff, los contratos, requisitos de aceptación y evidencia reproducible. Pídele hallazgos con gravedad, impacto y referencias. El coordinador contrasta, corrige y vuelve a comprobar los problemas confirmados. Distingue bloqueantes, errores relevantes, mejoras opcionales y preferencias. Registra en la PR qué se auditó, los hallazgos confirmados, las correcciones y checks del SHA candidato. Los bloqueantes abiertos impiden la integración.

## Contratos y evidencia

OpenSpec describe el comportamiento visible. El [mapa de contratos](contracts/) enlaza las definiciones ejecutables, sus pruebas y las garantías de compatibilidad. Los [ADRs](adr/) registran decisiones y consecuencias.

Introduce OpenAPI para HTTP cuando pueda compartir una fuente ejecutable con el validador del servidor o un cliente independiente. Usa JSON Schema en límites entre lenguajes y prueba consumidores reales. Si se selecciona Rust, los tipos de dominio irán detrás de la frontera elegida por el ADR, con paridad frente al contrato neutral. Conserva las migraciones versionadas y prueba tanto una instalación vacía como la actualización de datos representativos.

Para cada métrica o recomendación, prueba la unidad y granularidad, datos faltantes, límites de la ventana, población comparable y trazabilidad. Cuando se requiera inferencia, incluye tamaño de muestra e incertidumbre, y distingue comparación descriptiva y causalidad. Para ejemplos y CI usa datos sintéticos, emuladores o transportes inyectados. Registra por separado qué requiere Riot, Cloudflare o una cuenta de ChatGPT reales.

## Reanudación y medición

Empieza por [AGENTS.md](../AGENTS.md), `git status --short --branch`, `npm run spec -- list` y `npm run spec -- status --change <id>`. Lee la próxima tarea viable y los ADR vinculados. Antes de cerrar, actualiza solamente los checks respaldados por pruebas, anota bloqueos junto a la tarea y deja commits pequeños de tus archivos cuando el entorno lo permita. El par Git/OpenSpec conserva el estado.

Para retomar una ejecución de GitHub Actions con la CLI autenticada, usa `gh run watch <id> --exit-status`. Si falla, `gh run view <id> --log-failed` recupera sus fallos. Si el watch termina antes que CI, registra el run y el SHA en el cambio. Aplica la misma estrategia de espera a comandos largos y a las revisiones delegadas.

En la revisión de cada cambio, extrae de Git y CI el tiempo transcurrido, fallos de checks útiles y archivos con conflictos. Cuando el entorno los exponga, añade en la conversación de revisión los tokens de la tarea, reanálisis evitado y motivos de rechazo. Deja los valores desconocidos como desconocidos. Compara los primeros cinco cambios por tarea o escenario verificado, junto al tiempo dedicado a mantener specs. Retira pasos si el coste reiterado supera los errores o el retrabajo que detectan.
