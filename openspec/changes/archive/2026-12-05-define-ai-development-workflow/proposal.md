# Proposal

## Why

El inventario actual reúne trabajo vigente, bloqueado y aplazado, por lo que cada sesión puede gastar cuota reconstruyendo prioridades o reabrir tareas fuera de alcance. Con la cuota de ChatGPT Plus, la prioridad es completar más trabajo verificable y recuperable, aunque una tarea individual tarde más.

## What Changes

- Definir un procedimiento breve para que el agente principal localice el objetivo vigente, identifique una tarea autorizada y viable, acote el trabajo y elija una comprobación antes de editar. El procedimiento debe hacer visibles las dependencias, las pausas y los bloqueos que afectan a esa elección.
- Usar búsquedas, scripts, compiladores y pruebas para el trabajo determinista. Cuando la sesión permita elegir, ajustar modelo y esfuerzo a cada tramo. Empezar con esfuerzo bajo para ediciones acotadas con aceptación clara, medio para cambios funcionales y depuración ordinaria, y alto ante incertidumbre relevante o decisiones difíciles de revertir. Reservar un modelo más capaz o un esfuerzo superior para una decisión concreta cuyo coste de error lo justifique. Reducir el esfuerzo cuando se resuelva esa decisión. Si la sesión ofrece una selección fija, trabajar con ella y conservar un punto recuperable si compensa continuar en otra sesión.
- Mantener el trabajo en el agente principal. Recurrir a un subagente únicamente si una revisión independiente imprescindible o una comprobación especializada puede cambiar una decisión relevante y las comprobaciones del agente principal resultan insuficientes. Darle una pregunta, los archivos pertinentes y la evidencia ya reunida. Evitar la delegación anidada.
- Cerrar cada sesión de trabajo con la tarea, la rama o SHA, la evidencia de verificación y el siguiente paso o bloqueo. Medir el rendimiento del procedimiento por trabajo verificado, contexto reconstruido y retrabajo observado. Usar métricas de consumo cuando el cliente las exponga.
- Probar el procedimiento con un caso real del repositorio. Una sesión nueva, sin recurrir al historial del chat, debe poder identificar el objetivo, el alcance autorizado, la primera tarea viable, cómo verificarla y qué impide continuar con las demás. El cierre debe permitir que otra sesión retome el punto exacto sin repetir verificaciones cuya evidencia siga siendo aplicable.

## Dependencies

La definición del procedimiento puede avanzar de forma autónoma. Al continuar `streamline-desktop-delivery`, aplicar el procedimiento acordado y reconciliar sus requisitos de reanudación con esta capacidad. La etapa siguiente retoma la integración Tauri y decide runtime, almacenamiento y empaquetado. El diagnóstico general de CI puede prepararse en paralelo con la definición del procedimiento.

## Capabilities

### New Capabilities

### Modified Capabilities

- [`spec-driven-development`](../../../specs/spec-driven-development/spec.md) amplía la continuidad y coordinación para identificar trabajo autorizado y viable, recuperar evidencia y ajustar el esfuerzo del agente al riesgo de cada tarea.

## Impact

Afecta a las instrucciones de entrada en `AGENTS.md`, la guía de desarrollo, la guía de modelos y el modo de localizar el trabajo vigente desde el repositorio. El primer incremento se limita al procedimiento y a su prueba de reanudación. Los cambios de arquitectura, CI/CD y funcionalidad del producto corresponden a sus etapas.
