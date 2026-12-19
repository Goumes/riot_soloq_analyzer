# Design

## Context

RC.6 y las pruebas posteriores acreditan sus propios paquetes. El responsable probará primero el producto en Windows y comunicará sus impresiones en conversación. La distribución a otros jugadores queda a su iniciativa.

## Goals / Non-Goals

Decidir qué versión personal resulta utilizable y qué corregir en la siguiente. Conservar la revisión técnica independiente. Quedan fuera la captación de participantes, la telemetría y la construcción de otro canal de distribución o de comentarios.

## Decisions

1. **Identificar el candidato.** Vincular versión, SHA, huella del paquete y entorno Windows con las pruebas aplicables de instalación, recuperación, integridad, seguridad, accesibilidad y rendimiento. Reutilizar la [matriz](../../../docs/audit/strategic-evidence.md) y los controles vigentes de CI. Repetir mediciones afectadas por cambios de superficie o por un hito publicable. Las excepciones de [RC.6](../archive/2026-12-18-streamline-desktop-delivery/tasks.md#4-publicar-por-hitos) se limitan a ese paquete.
2. **Recorrer el producto.** Desde Inicio, partir de una inquietud o pedir orientación, contrastar un ejemplo, acordar un ejercicio, comprobar qué toca practicar, registrar una partida, leer el progreso, abrir su evidencia y volver al Coach para mantener, ajustar o cerrar. Documentar la ruta efectivamente seguida. Cubrir las variantes restantes con las pruebas de `personalize-training-loop`. La revisión técnica mantiene teclado, foco, lector y zoom al 200 % en el recorrido crítico.
3. **Recoger la experiencia.** Aceptar comentarios en lenguaje natural. Registrar versión, paso, expectativa, resultado y decisión sin incorporar conversaciones privadas ni datos del perfil. Preguntar solo por información que cambie el diagnóstico. Reutilizar el requisito o incidencia existente antes de proponer otra tarea. Una mejora opcional puede esperar. Un impedimento para completar el recorrido requiere corrección y nueva prueba dirigida.
4. **Resolver el hito.** Documentar aceptación explícita del responsable o cambios pendientes y el resultado de la revisión técnica. Los ensayos sintéticos y las versiones anteriores no sustituyen esa decisión. Medir tiempos y errores comparables si se quiere afirmar una mejora frente a RC.6. La aceptación funcional individual no precisa demostrar superioridad estadística.
5. **Más adelante.** Cuando el responsable comparta una versión, incorporar los comentarios que transmita con el mismo método. Solo evaluar utilidad sostenida con observaciones voluntarias de varias sesiones, condiciones de selección, cobertura, abandono e incertidumbre. Mantener ese criterio abierto en la matriz estratégica hasta disponer de evidencia.

## Risks / Trade-offs

- Una experiencia individual oculta necesidades de otros perfiles → limitar el dictamen al uso personal y comprobar técnicamente el aislamiento con perfiles sintéticos.
- Repetir todo el programa de ensayos ante cada comentario → vincular la regresión al paso afectado y conservar las verificaciones obligatorias del candidato.
