# Design

## Context

RC.6 y las pruebas posteriores acreditan sus propios paquetes. El responsable probará primero el producto en Windows y comunicará sus impresiones en conversación. La distribución a otros jugadores queda a su iniciativa.

## Goals / Non-Goals

Decidir qué versión personal resulta utilizable y qué corregir en la siguiente. Conservar la revisión técnica independiente. Quedan fuera la captación de participantes, la telemetría y la construcción de otro canal de distribución o de comentarios.

## Decisions

1. **Identificar el candidato.** Vincular versión, SHA, huella del paquete y entorno Windows con las pruebas aplicables de instalación, recuperación, integridad, seguridad, accesibilidad y rendimiento. Reutilizar la [matriz](../../../../docs/audit/strategic-evidence.md) y los controles vigentes de CI. Repetir mediciones afectadas por cambios de superficie o por un hito publicable. Las excepciones de [RC.6](../2026-12-18-streamline-desktop-delivery/tasks.md#4-publicar-por-hitos) se limitan a ese paquete.
2. **Recorrer el producto.** Desde Inicio, partir de una inquietud o pedir orientación, contrastar un ejemplo, acordar un ejercicio, comprobar qué toca practicar, registrar una partida, leer el progreso, abrir su evidencia y volver al Coach para mantener, ajustar o cerrar. Documentar la ruta efectivamente seguida. Cubrir las variantes restantes con las pruebas de `personalize-training-loop`. El responsable aplazó para después de la aceptación personal de r4 la revisión en WebView2 con teclado, retorno del foco, lector de pantalla y zoom al 200 %. Conservar la evidencia previa de Chromium dentro de su entorno.
3. **Recoger la experiencia.** Aceptar comentarios en lenguaje natural. Registrar versión, paso, expectativa, resultado y decisión sin incorporar conversaciones privadas ni datos del perfil. Preguntar solo por información que cambie el diagnóstico. Reutilizar el requisito o incidencia existente antes de proponer otra tarea. Una mejora opcional puede esperar. Un impedimento para completar el recorrido requiere corrección y nueva prueba dirigida.
4. **Resolver el hito.** Documentar aceptación explícita del responsable o cambios pendientes y el resultado de la revisión técnica. Los ensayos sintéticos y las versiones anteriores no sustituyen esa decisión. Medir tiempos y errores comparables si se quiere afirmar una mejora frente a RC.6. La aceptación funcional individual no precisa demostrar superioridad estadística.
5. **Más adelante.** Cuando el responsable comparta una versión, incorporar los comentarios que transmita con el mismo método. Solo evaluar utilidad sostenida con observaciones voluntarias de varias sesiones, condiciones de selección, cobertura, abandono e incertidumbre. Mantener ese criterio abierto en la matriz estratégica hasta disponer de evidencia.

## Risks / Trade-offs

- Una experiencia individual oculta necesidades de otros perfiles → limitar el dictamen al uso personal y comprobar técnicamente el aislamiento con perfiles sintéticos.
- Repetir todo el programa de ensayos ante cada comentario → vincular la regresión al paso afectado y conservar las verificaciones obligatorias del candidato.

## Corrección de 2.1 · Acuerdo desde el escritorio

El responsable observó que el Coach describía el ejercicio sin presentar una tarjeta y que Inicio y Evolución no mostraban el nuevo recorrido. Se aplican [las propuestas de Coach](../../../specs/coach-workspace/spec.md) y [la confirmación verificable de escritorio](../../../specs/desktop-execution/spec.md). El puente puede preparar objetivos y planes personales. Solo la interfaz del perfil puede decidir sobre la versión pendiente de un turno completado. Mantener el aislamiento, el rechazo y la aplicación única. Orientar al jugador sin acuerdo personal también cuando tiene un objetivo anterior.

Separar enlaces de la narración y señalar las fuentes no verificadas fuera de la frase. Antes de recomendar retirarse tras una baja, contrastar las bajas propias con muertes posteriores en 10, 15 y 30 segundos, por partida reciente del rol con cronología reconciliada. Comparar solo ventanas completas, excluir empates temporales ambiguos y declarar cobertura. Una muerte puede seguir a varias bajas. Esta frecuencia no mide la intención. Cada acuerdo usa su referencia y progreso disponibles o reflexión cualitativa si carece de medida. Repetir el alta, confirmación y lectura desde otra conversación en el candidato corregido.
