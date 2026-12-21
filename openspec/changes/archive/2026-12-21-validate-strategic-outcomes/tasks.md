## 1. Protocolo

- [x] 1.1 Revisar la matriz fijada en `stabilize-profile-core` 1.2 y comprobar por hito la equivalencia de SHA, instalador, huellas, muestras y entorno. Identificar las comparaciones que requieren nueva medición. Registrar revisores por arquitectura, datos/estadística, seguridad/QA y UX, y reutilizar las pruebas históricas en su entorno original.

[Matriz, revisión independiente y reproducción](../../../../docs/audit/strategic-evidence.md). Corte `3704f15` frente a `0021fbc`, WSL2 x64 y Node 22.23.4. Las cuatro ejecuciones con el guion de `d5a7e56` conservaron cinco huellas y 29 solicitudes por ejecución. Se contrastaron los cuatro activos de RC.6 con el acta. La matriz identifica las mediciones pendientes por disciplina.

## 2. Validación de recorridos

- [x] 2.1 Probar con el responsable el recorrido personal del [diseño](design.md#decisions) en el candidato Windows de `personalize-training-loop`. Registrar versión, SHA, huella, entorno, pasos realizados, dificultades y decisión en un acta breve a partir de sus comentarios. Enlazar la evidencia previa de accesibilidad y repetir en el candidato corregido los pasos bloqueados.
  - Enlazar las pruebas de sincronización 2.5 y [entrenamiento 3.4](../2026-12-19-personalize-training-loop/verification.md) aplicables al candidato. Verificar en WebView2 la actualización manual y el regreso opcional tras minimizar la ventana al menos un minuto. Documentar la transición de partidas recientes a práctica y revisión. Dejar aplazada por decisión del responsable la verificación de accesibilidad en WebView2. Repetir solo las variantes afectadas, además de los controles obligatorios del paquete.
  - [Candidato 24c96a7 y controles pendientes](evidence/personal-windows.md).
  - [Corrección r3](evidence/personal-windows.md#corrección-del-coach--r3). Verificar la tarjeta pendiente y la decisión desde el perfil, referencias legibles, contraste de oportunidades, orientación en Inicio y Evolución y lectura del acuerdo en otra conversación. Repetir en Windows con el responsable.
  - [Tarjetas y referencias en r4](evidence/personal-windows.md#tarjetas-y-referencias-en-r4). [Prueba parcial del responsable](evidence/personal-windows.md#prueba-parcial-del-responsable) con Inicio, Plan, Evolución y persistencia correctos. [Conversación nueva sin adjuntos](evidence/personal-windows.md#conversación-nueva-con-el-perfil-sintético-de-r4) comprobada con el proveedor real y el perfil sintético. [Evolución tras el registro](evidence/personal-windows.md#evolución-tras-el-registro-en-r4) comprobada con el perfil sintético. [Aceptación funcional de r4 en Windows 11](evidence/personal-windows.md#aceptación-funcional-de-r4-en-windows-11) y actualización manual con cuenta real confirmadas por el responsable. [WebView2 y regreso opcional](evidence/personal-windows.md#regreso-en-windows-11) comprobados.
- [x] 2.2 Comparar rendimiento, integridad de copias y migraciones, CI, dependencias/licencias y Coach con fixtures comunes. Enlazar los informes de CI y licencias producidos por `streamline-development-loop` y comprobar su aplicabilidad al paquete.
  - [Estado de las seis subtareas, resultados y condiciones de reanudación](evidence/comparison.md).
- [x] 2.3 Verificar dos compilaciones limpias, su procedencia y diferencias. Probar instalación, actualización y recuperación en Windows sobre el paquete identificado por SHA-256. Documentar resultados y excepciones específicas del hito.

La [aceptación funcional del ZIP anterior](../2026-12-19-redesign-frontend/tasks.md) corresponde a `2bfa906`. La decisión sobre r4 se recoge por separado en el acta de 2.1. La evaluación longitudinal de la antigua 2.4 queda [fuera de la cola](../../../../docs/rewrite-roadmap.md#trabajo-fuera-de-la-cola).

## 3. Dictamen individual

- [x] 3.1 Tras 2.1, contrastar la decisión del responsable y los controles del candidato con la matriz de evidencia. Registrar alcance aceptado, regresiones, correcciones verificadas y límites. Comprobar que cada hallazgo pendiente tiene una decisión y que la aceptación personal deja abierta la utilidad sostenida para otros jugadores.

[Dictamen individual de r4](evidence/personal-windows.md#dictamen-individual-de-r4).

## Registro de 2.3 · Ensayo Windows

- A. Protocolo fijado. Dos runners Windows 2025 desechables sin caché de compilación. Configuración de Riot sintética y versión interna 2.0.0-rc.7 sobre `0e5aed0`. La prueba portátil de interfaz queda fuera de esta medición.
- B. [Compilaciones verificadas y comparadas](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50477633807) con el guion de `e100de2` en la rama `test/windows-recovery-0e5aed0`. Coinciden 2.878 de 2.986 archivos. Las huellas de los instaladores difieren. [Resultado](evidence/windows-builds.json).
- C. Instalación de la referencia y apertura del candidato tras actualizar verificadas en ambas máquinas. [Ensayo adicional en limpio](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50479070904) superado para el mismo código en el paquete estándar de prueba.
- D. Actualización normal verificada con marcador SQLite y 2.986 archivos. Interrupción y recuperación verificadas en el segundo runner.
- E. [Acta y límites verificados](evidence/windows.md) con los tres jobs y los inventarios. Las compilaciones difieren en 108 archivos. La entrega privada requiere la validación del paquete concreto.
