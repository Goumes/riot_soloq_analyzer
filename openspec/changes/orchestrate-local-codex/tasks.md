# Tasks

## 1. Comprobar viabilidad antes de desarrollar el selector

- [ ] 1.1 Reproducir la auditoría del diseño desde una instalación limpia en Dev Container. Registrar SHA, versiones fijada e instalada, esquema generado, enlaces oficiales y matriz de señales disponibles por versión sin datos de cuenta.
- [ ] 1.2 Preparar una prueba mínima por stdio y un servidor simulado. Comprobar con node --test que una clave, un proveedor alternativo, exceso de pago, delegación obligatoria o permisos incompatibles impiden enviar turnos.
- [ ] 1.3 Verificar con dos turnos sintéticos el cambio real de modelo y esfuerzo en el mismo hilo. Registrar la fuente de confirmación, la recuperación del dato previo, las lecturas de cuota y los contadores de caché. Identificar cualquier campo no verificable.
- [ ] 1.4 Ejecutar la comparación acotada del diseño con presupuesto previo. Entregar casos, comandos, huellas, mediciones por réplica y decisión reproducible sobre calidad, cuota, caché y autonomía. Comprobar con datos sintéticos que un reinicio o delta indistinguible no acredita ahorro.
- [ ] 1.5 Registrar la decisión en un ADR y contrastarla con el delta. Si C no cumple, detener su implementación y actualizar propuesta, escenarios, tareas y roadmap según la evidencia antes de seguir.

## 2. Aplicar solo el alcance acreditado

- [ ] 2.1 Consolidar la política de tres niveles y sus referencias en la guía, AGENTS.md y el procedimiento. Verificar que la CLI conserva sus ajustes, que se mantiene la revisión independiente y que existe una sola tabla de selección ejecutable.
- [ ] 2.2 Implementar reglas configurables y simulación local. Cubrir con node --test fase desconocida, catálogo paginado, pares inválidos, riesgo, escalado acotado, retorno, espera externa, reserva, agotamiento y cuota ausente. Comprobar cero inferencias de clasificación.
- [ ] 2.3 Incorporar la entrada Node opcional con las protecciones probadas en 1.2. Probar con eventos simulados el orden de turnos, redirección, aprobación, cancelación, desconexión y reanudación sin duplicar efectos ni lanzar agentes.
- [ ] 2.4 Mostrar motivo, par solicitado, observado y efectivo. Probar eventos tardíos y duplicados, ceros, ausencias y reinicios. Verificar con valores señuelo que el resumen y la exportación voluntaria excluyen contenido sensible.
- [ ] 2.5 Documentar instalación, configuración, límites y retorno a CLI. Reproducir los ejemplos en Dev Container y comprobar codex --version, npm run spec -- list y la reanudación convencional sin cambios globales.

## 3. Verificar la integración

- [ ] 3.1 Ejecutar node --test scripts/tests/*.test.mjs y npm run spec:check en el candidato. Registrar SHA, entorno y resultado de la comprobación de extremo a extremo con la modalidad acreditada.
- [ ] 3.2 Obtener revisión independiente de autenticación, permisos, mediciones y continuidad. Registrar hallazgos, correcciones, checks y SHA integrado de la PR de implementación antes del archivo.

## Workflow follow-up

- Incorporar el delta y archivar mediante OpenSpec tras verificar todas las tareas. Actualizar el roadmap y comprobar la integración del archivo.
