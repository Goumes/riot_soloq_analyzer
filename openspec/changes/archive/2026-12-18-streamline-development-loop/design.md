# Design

## Context

`scripts/project-status.mjs` cuenta tareas y presenta las tres modificaciones más recientes. Una copia limpia altera ese orden. El Dev Container encadena `setup` y `spec:setup`. El escáner y los hooks dependen de `repo:setup`. GitHub valida OpenSpec aparte y decide los trabajos de producto con `ci-product-changed.sh` y `ci-check-results.sh`.

## Goals / Non-Goals

Acortar desde la preparación hasta la primera verificación útil y desde la PR hasta la reanudación. El alcance termina en la integración y el archivo del cambio. Las publicaciones privadas, la protección de ramas y la política de revisión tienen sus propios contratos.

## Decisions

1. **Una fuente por decisión.** Leer la tabla de orden del roadmap y los estados de cada `tasks.md`. El inventario explica evidencia y alcance. Evitar duplicar una cola en JSON o en AGENTS. Validar las dependencias entre tareas cuando una evaluación tiene varias etapas. Por ejemplo, el protocolo precede a la medición y el dictamen consume sus resultados. Exponer referencias rotas, duplicados, ciclos y bloqueos parciales. Mantener el modo offline y la consulta remota acotada del resumen existente.
2. **Preparación por necesidad.** Distinguir planificación, desarrollo web, puente y Windows. Comprobar CLI fijada, skills, hooks y escáner antes de reinstalar. Separar diagnóstico de reparación explícita. Conservar configuración personalizada, datos de prueba y cambios locales.
3. **Selección única.** Reutilizar el selector de CI con una explicación por superficie. Comprobar ambos lados de renombres. Limitar la vía documental a Markdown y metadatos de cambio reconocidos. La configuración global, scripts y entradas desconocidas siguen la ruta conservadora. Probar también el árbol sucio y archivos nuevos antes del commit. Identificar cuándo la plataforma local solo permite una comprobación parcial.
4. **Calidad y coste.** Medir el formato actual con la herramienta de web y acotar su aplicación a los archivos afectados. Revisar cambios de dependencias y licencias frente a los manifiestos y lockfiles, documentar excepciones y reservar la auditoría del paquete para el hito. Una build por combinación equivalente de entradas y entorno. Conservar el escaneo de secretos del índice e historial.
5. **Integración.** Registrar SHA de base y candidato, superficie, resultados y enlace al run. Agrupar la espera remota y consultar únicamente los fallos relevantes. Volver a comprobar el SHA integrado y sincronizar la base. La evidencia previa requiere equivalencia explícita.

## Risks / Trade-offs

Una omisión incorrecta puede ocultar una regresión. Comparar primero el plan propuesto con la matriz vigente y activar la selección nueva tras probar errores, cancelaciones y base desconocida. Ante discrepancias, volver al selector anterior y a la validación completa. El propio archivo de este cambio debe pasar la comprobación de enlaces y dependencias con el sucesor en primer lugar.
