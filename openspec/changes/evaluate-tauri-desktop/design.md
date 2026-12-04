## Context

La interfaz React se sirve desde un Worker y el puente de coach local tiene su propio límite de confianza. La instalación Windows anterior aporta un formato de respaldo que se puede importar al navegador.

## Decisions

- Fijar recorridos y criterios antes de evaluar. Incluir respaldo e importación, vídeo local, acceso al coach, inicio en frío, memoria, instalación y actualizaciones. Identificar con precisión los recorridos donde el navegador no cubra la necesidad.
- Comparar las capacidades requeridas con permisos del contenedor, almacenamiento y actualizaciones. Si hace falta un prototipo, usar datos sintéticos y el menor conjunto de permisos posible. Registrar entorno, versiones y método de cada medida, junto con plataformas sin evidencia.
- Añadir un ADR que indique la evidencia de la opción escogida y cuándo conviene reabrir la decisión. Registrar el esfuerzo de distribución y mantenimiento y los pasos de una futura propuesta si se aprueba el empaquetado.

## Risks / Trade-offs

La viabilidad de firma, actualizaciones, soporte de plataforma o enlace con otros procesos puede determinar el resultado aunque una demostración local funcione. Evaluar esos puntos por separado y dejar explícitos los costes pendientes de verificar.
