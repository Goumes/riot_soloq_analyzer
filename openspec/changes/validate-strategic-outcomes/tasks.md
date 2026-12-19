## 1. Protocolo

- [x] 1.1 Revisar la matriz fijada en `stabilize-profile-core` 1.2 y comprobar por hito la equivalencia de SHA, instalador, huellas, muestras y entorno. Identificar las comparaciones que requieren nueva medición. Registrar revisores por arquitectura, datos/estadística, seguridad/QA y UX, y reutilizar las pruebas históricas en su entorno original.

[Matriz, revisión independiente y reproducción](../../../docs/audit/strategic-evidence.md). Corte `3704f15` frente a `0021fbc`, WSL2 x64 y Node 22.23.4. Las cuatro ejecuciones con el guion de `d5a7e56` conservaron cinco huellas y 29 solicitudes por ejecución. Se contrastaron los cuatro activos de RC.6 con el acta. La matriz identifica las mediciones pendientes por disciplina.

## 2. Validación de recorridos

- [ ] 2.1 Comparar tres tareas con el mismo guion (identificar el progreso, abrir su evidencia y escoger qué entrenar) en ventanas representativas de Windows, incluido escritorio amplio, con 200 % de zoom, teclado y lector de pantalla en el recorrido crítico. Aplicar 360/768 px y la matriz web/móvil cuando se apruebe esa fase. Registrar éxito de tareas, tiempo y errores frente a la referencia.
- [x] 2.2 Comparar rendimiento, integridad de copias y migraciones, CI, dependencias/licencias y Coach con fixtures comunes. Enlazar los informes de CI y licencias producidos por `streamline-development-loop` y comprobar su aplicabilidad al paquete.
  - [Estado de las seis subtareas, resultados y condiciones de reanudación](evidence/comparison.md).
- [x] 2.3 Verificar dos compilaciones limpias, su procedencia y diferencias. Probar instalación, actualización y recuperación en Windows sobre el paquete identificado por SHA-256. Documentar resultados y excepciones específicas del hito.
- [ ] 2.4 Tras `track-training-outcomes`, evaluar sesiones y objetivos de participantes voluntarios. Informar cobertura, selección, abandono e incertidumbre con datos agregados y conservar abierto el criterio cuando falte evidencia.

- **Bloqueo.** 2.1 El responsable confirmó el funcionamiento de ambas versiones del ZIP `2bfa906` el 19 de diciembre de 2026. La [aceptación funcional](../archive/2026-12-19-redesign-frontend/tasks.md) cubre el recorrido de revisión. Para comparar progreso, apertura de evidencia y elección de entrenamiento faltan registros por tarea y versión de éxito, tiempo y errores, con las ventanas y el entorno de la sesión. No se asignan tiempos ni tasas a la confirmación global.
- **Bloqueo.** 2.4 El [seguimiento](../archive/2026-12-19-track-training-outcomes/tasks.md) está disponible. Faltan observaciones longitudinales voluntarias. Las partidas sintéticas no acreditan el resultado del jugador.

## 3. Dictamen

- [ ] 3.1 Publicar resultados por criterio, regresiones, bloqueos y responsables de revalidación; exigir evidencia alojada, de cohortes o de escritorio solo para capacidades cuyo éxito depende de ellas. Mantener el cierre abierto mientras quede un criterio imprescindible sin verificar.

## Registro de 2.3 · Ensayo Windows

- A. Protocolo fijado. Dos runners Windows 2025 desechables sin caché de compilación. Configuración de Riot sintética y versión interna 2.0.0-rc.7 sobre `0e5aed0`. La prueba portátil de interfaz queda fuera de esta medición.
- B. [Compilaciones verificadas y comparadas](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50477633807) con el guion de `e100de2` en la rama `test/windows-recovery-0e5aed0`. Coinciden 2.878 de 2.986 archivos. Las huellas de los instaladores difieren. [Resultado](evidence/windows-builds.json).
- C. Instalación de la referencia y apertura del candidato tras actualizar verificadas en ambas máquinas. [Ensayo adicional en limpio](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50479070904) superado para el mismo código en el paquete estándar de prueba.
- D. Actualización normal verificada con marcador SQLite y 2.986 archivos. Interrupción y recuperación verificadas en el segundo runner.
- E. [Acta y límites verificados](evidence/windows.md) con los tres jobs y los inventarios. Las compilaciones difieren en 108 archivos. La entrega privada requiere la validación del paquete concreto.
