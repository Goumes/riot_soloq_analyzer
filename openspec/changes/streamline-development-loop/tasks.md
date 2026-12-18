# Tasks

## 1. Medir y preparar

- [ ] 1.1 Registrar la línea base desde un clon limpio y un worktree preparado. Medir tiempo hasta identificar tarea y primera validación, comandos repetidos y consultas remotas. Guardar SHA, entorno y muestras para un cambio OpenSpec y otro mixto. Reutilizar runs existentes con superficies equivalentes.
- [ ] 1.2 Unificar la guía de instalación y la preparación del contenedor por superficie. Comprobar dos ejecuciones consecutivas, lockfiles, skills, hooks propios y personalizados, escáner ausente y trabajo local conservado. Documentar la recuperación de cada fallo.

## 2. Reanudar desde el repositorio

- [ ] 2.1 Hacer que el resumen explique prioridad, tarea, criterio y bloqueo. Probar sin red, sin gh, con fechas invertidas, cambio parcialmente bloqueado, rama divergente y worktree ajeno. Confirmar que consultar el estado conserva los archivos y referencias.
- [ ] 2.2 Validar en local y en el check de OpenSpec los enlaces, IDs, estados y dependencias del roadmap. Probar referencia rota, ciclo real frente a dependencias por etapas, prioridad duplicada, cambio retirado con directorio vacío y transición de activo a archivado. Documentar cómo actualizar el orden una sola vez.

## 3. Validar por superficie

- [ ] 3.1 Exponer el plan local a partir del selector de CI. Contrastar base y SHA, índice, archivos nuevos, renombres, Markdown con metadatos de cambio, cambios mixtos y base desconocida con revisiones Git sintéticas. Actualizar la matriz de la guía.
- [ ] 3.2 Aplicar la selección comprobada en CI y verificar con las pruebas de entrega y una PR que ambos checks obligatorios se emiten. Probar que una clasificación fallida o un job aplicable ausente, cancelado o fallido impiden integrar. Contar builds y ensayos Windows por superficie.
- [ ] 3.3 Incorporar formato y revisión de dependencias y licencias según entradas afectadas. Verificar casos conformes, formato incorrecto y dependencia sin licencia identificada. Documentar la resolución de excepciones y el coste medido.

## 4. Comprobar el ciclo completo

- [ ] 4.1 Probar la reanudación de una PR con cambio de base o candidato, espera acotada y diagnóstico de fallo. Registrar el SHA revisado, checks y siguiente acción. Verificar con una segunda sesión que identifica la evidencia reutilizable.
- [ ] 4.2 Repetir 1.1 con los mismos casos. Publicar comparación de tiempos, comandos, jobs y consultas. Acreditar selección idéntica en ambas copias, una sola build por entrada equivalente y eliminación de trabajo redundante sin pérdida de cobertura. Resolver regresiones antes de cerrar.

## Workflow follow-up

En curso en `dev/streamline-loop`. [Mediciones y entorno](evidence.md). Verificar los checks y el SHA integrado antes de cerrar las tareas.

- Integrar deltas y archivo por PR, verificar el SHA de `develop` y comprobar que el resumen ya selecciona `stabilize-profile-core`.
