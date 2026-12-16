# ADR 0003 · Tauri para integrar SoloQ Lab en Windows

Estado: aceptado.

## Decisión

Tauri con WebView2 es el contenedor inicial del producto de escritorio. React y el motor analítico TypeScript se comparten con la web. Rust se usa para la ventana, la integración del sistema operativo y los límites nativos que se definan en cada entrega. El criterio de una eventual migración analítica sigue en el [ADR 0002](0002-evaluar-nucleo-analitico-rust.md).

La primera integración abre la aplicación completa con su Worker local. La migración preserva dashboard, rangos, historial, revisión, vídeo, Coach y copias. La persistencia offline y la sincronización tendrán contratos propios de propiedad, recuperación y separación por perfil. La PWA sigue siendo una opción para la web y el puente sigue prestando el Coach local con su autenticación existente.

## Evidencia

| Medida en Windows | Tauri | Electron |
|---|---:|---:|
| Dashboard, p95 con proceso inicializado | 428 ms | 446 ms |
| Primera apertura del historial, p95 | 338 ms | 337 ms |
| Filtro, p95 con historial abierto | 22 ms | 22 ms |
| Lanzamiento hasta gráfico de rango disponible, p95 | 1685 ms | 479 ms |
| CPU en reposo del árbol durante un minuto | 0,046 % | 0,000 % |
| Memoria residente privada del árbol | 75,0 MiB | 74,1 MiB |
| Suma de memorias residentes del árbol | 340,8 MiB | 278,5 MiB |

Los dos contenedores cumplieron los presupuestos de arranque del piloto, dashboard, filtros y CPU en reposo. El acceso inicial al historial supera 100 ms en los tres motores del dashboard. Chromium dio 1093 ms para dashboard, 339 ms para historial y 22 ms para filtro. La PWA se reabrió offline con el contenido sintético ya preparado y sobrevivió a una actualización incompleta. [Run del dashboard](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47511099917) · [Run del piloto y PWA](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47506713478)

Electron abrió el piloto de rango 1206 ms antes a p95, una ventaja material de ese recorrido. La comparación usó perfiles nuevos y el protocolo local de Tauri frente a Electron con un servidor local ya iniciado. La apertura nativa del producto con servicio, autenticación y datos equivalentes queda para la medición del paquete que se vaya a distribuir. La suma residente incluye páginas potencialmente compartidas y la privada las excluye. El ensayo tampoco mide el consumo del sistema al restaurar un histórico. Los ensayos del dashboard y de rango usaron VMs diferentes.

En la navegación y el uso de la plataforma evaluados, ambos contenedores ofrecen resultados prácticamente equivalentes. El presupuesto de arranque admite el resultado del piloto Tauri y se conserva como puerta del producto. La preferencia acordada por Tauri decide la adopción con estas condiciones.

La cronología, el selector y la exportación se comprobaron en los tres motores. La reproducción y búsqueda offline se verificaron en Chromium con WebM sintético. Se verificaron la restauración de 1.001 partidas, la reanudación tras un fallo de D1 y tras un límite del proveedor, y dos callbacks concurrentes del Coach con un solo efecto en el Worker. El ensayo de aislamiento de ese Worker usó dos identidades sintéticas con un proveedor emulado. La publicación alojada conserva su comprobación de proveedor autorizada.

## Distribución y reevaluación

Tauri usa el WebView del sistema y requiere verificar sus versiones de destino, multimedia, caché y comportamiento en una cuenta nueva. Las capacidades nativas comienzan vacías y cualquier permiso nuevo se limita a su ventana, comando y datos. Un instalador de producto debe acreditar procedencia, instalación como usuario estándar, actualización, recuperación y conservación del perfil. El instalador histórico de Electron ya verificó importación y reinstalación y pesaba 442.277.413 bytes. El laboratorio Tauri acredita arranque con WebView2. El tamaño y la actualización del instalador de producto se miden al construirlo.

Antes de publicar una versión de escritorio, medir la primera apertura <3 s y la reapertura <1,5 s desde el lanzamiento hasta que el perfil esté listo, dashboard <500 ms, navegación y filtros <100 ms, CPU en reposo <1 %, RAM total atribuible <200 MB y fluidez de la interfaz. Medir también CPU, memoria y tiempo con históricos de tamaño representativo. Corregir los regresos comunes en el código compartido y registrar las excepciones con datos. Reabrir la decisión si Tauri falla un presupuesto material en el producto después de corregir las causas razonables, si WebView2 dificulta recorridos centrales de forma reproducible o si otro contenedor demuestra una ventaja sustancial en el mismo guion.

El 16 de diciembre de 2026 el responsable aceptó los tiempos de apertura observados tras desacoplar el inicio del Coach y actualizó los límites del instalador. La compilación diagnóstica tardó 2.823,8 ms en la primera apertura y entre 1.073,2 y 1.304,2 ms en tres reaperturas en Windows Server 2025 x64. La comprobación de cada hito se realiza con el instalador que se va a entregar.
