# Design

## Context

La [propuesta](proposal.md) parte de un flujo con OpenSpec y un resumen local que muestra los cambios modificados más recientemente. El resumen ayuda a recuperar el estado de Git y los bloqueos registrados. La prioridad efectiva depende de las decisiones del usuario, el roadmap y las condiciones anotadas en cada cambio.

## Goals / Non-Goals

La primera entrega habilita un recorrido local y reproducible desde `AGENTS.md` hasta la siguiente tarea autorizada y su evidencia. La política de ramas, los workflows de CI/CD y las decisiones de arquitectura y producto se tratarán en sus etapas.

## Decisions

1. **Un punto de entrada para el trabajo vigente.** Usar `AGENTS.md` como entrada y dejar una referencia explícita al objetivo y cambio vigentes en el roadmap. El roadmap enlaza a OpenSpec, donde la propuesta fija el alcance, el diseño explica las decisiones y las tareas conservan los prerrequisitos, resultados y bloqueos concretos. Los ADR aportan la evidencia de decisiones como el aplazamiento de Rust. El resumen local sigue sirviendo de inventario. La secuencia de entrada consulta el objetivo antes de usar la fecha de modificación o los conteos de OpenSpec. Una tarea se considera viable cuando sus dependencias están satisfechas y la autorización cubre su alcance. Si aparece una decisión material fuera de ese alcance, registrar el punto pendiente para que el usuario decida.
2. **Una guía para decidir cuánto esfuerzo invertir.** Mantener los criterios en `docs/codex-models.md` y enlazarlos desde las instrucciones de entrada. Antes de escalar, formular la pregunta que hay que resolver y reunir los resultados pertinentes mediante herramientas deterministas. Usar los modelos y niveles que la sesión permita, con un nivel inicial según el riesgo y con reducción de esfuerzo cuando vuelva a estar claro el camino. Aplicar el mismo criterio a la delegación y recurrir primero a evidencia determinista o revisión humana disponible cuando satisfagan la necesidad. Colocar la instrucción operativa sobre delegación en el flujo vigente y corregir el pasaje contradictorio de la visión.
3. **Un cierre que permita recuperar evidencia.** Junto a la tarea, registrar la revisión y el resultado de verificación, con el comando o enlace que permita reproducirlo, además de la próxima acción o el impedimento. Si hay cambios locales, precisar qué pertenece a la tarea y dejar una referencia reproducible que respete las ediciones ajenas. Reutilizar resultados cuando la superficie comprobada, los datos de prueba y el entorno relevante sigan siendo equivalentes.
4. **Ensayo en dos sesiones.** Usar este cambio como primer trabajo vigente y como caso real de prueba. En un checkout o snapshot recuperable, una sesión nueva parte de `AGENTS.md` sin el chat anterior, identifica la siguiente tarea autorizada y explica por qué las tareas bloqueadas, pausadas o aplazadas del caso quedan fuera de su selección. Una segunda sesión lee el cierre y señala qué resultado puede reutilizar. Registrar la revisión, el escenario verificado, el contexto reconstruido y el retrabajo observado. Añadir métricas de consumo solo cuando estén disponibles.

## Risks / Trade-offs

- **El objetivo vigente caduca.** Actualizar su referencia al cerrar la etapa o cuando el usuario cambie la prioridad. Mantener el avance detallado en OpenSpec.
- **El flujo se convierte en más carga documental.** Usar una entrada breve, conservar la evidencia junto a la tarea y comprobar la navegación real antes de ampliar el resumen o añadir automatización.
- **La evidencia depende del checkout.** Registrar el alcance de las modificaciones locales. Para el ensayo, usar un estado recuperable que incluya las instrucciones, la tarea y la evidencia objeto de la prueba.
