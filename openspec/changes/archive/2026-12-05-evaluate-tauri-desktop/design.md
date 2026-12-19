## Context

La interfaz React se sirve desde un Worker y el puente de coach local tiene su propio límite de confianza. La instalación Windows anterior aporta un formato de respaldo que se puede importar al navegador.

## Decisions

- Fijar recorridos y criterios antes de evaluar. Incluir respaldo e importación, vídeo local, acceso al coach, inicio en frío, memoria, instalación y actualizaciones. Identificar con precisión los recorridos donde el navegador no cubra la necesidad.
- Comparar las capacidades requeridas con permisos del contenedor, almacenamiento y actualizaciones. Si hace falta un prototipo, usar datos sintéticos y el menor conjunto de permisos posible. Registrar entorno, versiones y método de cada medida, junto con plataformas sin evidencia.
- Añadir un ADR que indique la evidencia de la opción escogida y cuándo conviene reabrir la decisión. Registrar el esfuerzo de distribución y mantenimiento y los pasos de una futura propuesta si se aprueba el empaquetado.

## Matriz de comparación

La referencia de producto es la web privada en `f005065`, con el piloto Tauri de rango como referencia de experiencia en Windows. El corte histórico de Electron es `v1.9.0` (`8ef2634`). Usar su instalador para verificar capacidades conservadas y reproducir un mismo corte de interfaz en cada contenedor para comparar rendimiento. La evaluación incluye una PWA con almacenamiento offline y una variante híbrida con la web y el puente local. Registrar la ausencia de una variante ejecutable como pendiente en la fila afectada.

| Recorrido | Guion común y evidencia | Permisos mínimos |
|---|---|---|
| Arranque, dashboard y navegación | Abrir el mismo perfil sintético, comprobar su resumen, cambiar filtros y abrir una partida. En rango, comprobar cuatro observaciones, 0 LP, hueco y cambio de medida. Repetir con historial sintético equivalente. | Recursos propios y lectura del perfil activo. En Tauri, partir de la lista vacía de capacidades del piloto. |
| Offline, copia y restauración | Abrir un perfil ya preparado tras cortar red, recuperar el último estado visible y distinguir operaciones pendientes. Exportar una copia versionada, importarla en un perfil desechable y cotejar filas, enlaces y huellas. Simular corte durante la restauración. | Selección explícita de fichero y almacenamiento de aplicación asociado al perfil. La prueba de restauración usa copias sin claves ni sesiones. |
| Revisión y vídeo local | Abrir una partida y cargar el mismo VOD local mediante selector. Verificar reproducción, búsqueda y cancelación del selector, con y sin conectividad. | Lectura del fichero elegido. Autorización por fichero durante el recorrido. |
| Coach y sincronización | Recuperar un turno guardado offline, simular un turno nuevo, un reintento y cambio de perfil, verificar procedencia y un efecto por callback. Simular señal pospartida, interrupción y reanudación. Medir el procesamiento con históricos sintéticos y una distribución representativa de cronologías. | Coach mediante puente autenticado y correlacionado con el perfil y el turno. Notificaciones solo tras consentimiento. Mantener la clave de Riot fuera de la app distribuida y limitar las señales a los usos permitidos. [Políticas de Riot](https://developer.riotgames.com/docs/lol) |
| Instalación, actualización y recuperación | Instalar o habilitar en una cuenta limpia, iniciar, actualizar conservando datos y recuperar una versión funcional tras un fallo. Registrar bytes, tiempos, dependencias, firma, privilegios y coste operativo. | Usuario estándar y canal de distribución verificable. Los secretos de distribución quedan fuera del cliente. |

Para cada variante, usar una compilación de producción con commit, versión del runtime, hardware, almacenamiento, resolución, modo de energía y condiciones de red anotados. Ejecutar al menos 30 repeticiones por variante y guion de latencia en el mismo Windows. Alternar candidatos para reducir el efecto de temperatura y carga. Registrar datos crudos, errores y percentiles por rango más próximo. Con 30 muestras, p99 equivale al máximo observado.

| Presupuesto | Punto de medida |
|---|---|
| Frío <2 s y caliente <1 s | Medir desde la acción de lanzamiento hasta que se vea el primer contenido utilizable. En frío, cerrar el árbol anterior e iniciar con un perfil preparado equivalente. En caliente, conservar cachés y el estado previsto por la variante y describir qué procesos siguen vivos. |
| Navegación y filtros <100 ms, dashboard <500 ms | Medir de la acción al primer cuadro con resultado actualizado y del inicio de la navegación del dashboard hasta el contenido utilizable. Evaluar p95 y conservar p50/p99 para ver la dispersión. |
| RAM total <200 MB, CPU en reposo <1 %, 60 FPS | Contabilizar host, renderizadores y auxiliares atribuibles. Anotar método para memoria compartida. Muestrear un minuto de reposo estabilizado y medir tiempos entre cuadros durante desplazamiento y cambio de vista. |
| CPU y RAM bajo carga | Medir el árbol completo al procesar históricos, al sincronizar y al restaurar. Registrar CPU total y máxima, pico de memoria, tamaño de carga y recuento de filas. |

La web alojada y PWA requieren comprobar la frontera de identidad del Worker y las políticas de caché por perfil. Electron añade servidor y runtimes locales, así como IPC con remitente validado. Tauri añade permisos por ventana y comando en cuanto el recorrido necesite capacidades nativas. La variante híbrida debe conservar el aislamiento tanto en el Worker como en la frontera local con el puente. Las comprobaciones de aislamiento aún pendientes se siguen en [`harden-security`](../2026-12-19-harden-security/tasks.md). [Capacidades de Tauri](https://v2.tauri.app/security/capabilities/) · [Seguridad de Electron](https://www.electronjs.org/docs/latest/tutorial/security) · [Operación offline en PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation)

El alcance de esta decisión se cierra al disponer de evidencia comparativa suficiente del producto y del piloto. Los presupuestos de producto son puertas de distribución para su implementación. Si las diferencias de producto son pequeñas, la elección es Tauri. Una ventaja material y reproducible de Electron en la aplicación completa puede reabrir la decisión. TypeScript conserva el motor analítico según el ADR 0002.

## Risks / Trade-offs

La viabilidad de firma, actualizaciones, soporte de plataforma o enlace con otros procesos puede determinar el resultado aunque una demostración local funcione. Evaluar esos puntos por separado y dejar explícitos los costes pendientes de verificar.
