# Comprobación opcional en Windows físico

Usa los comandos de escritorio desde una copia nativa del repositorio. Empieza con el entorno de prueba sintético y cierra las ventanas de la ejecución anterior. Registra el commit, la compilación, Windows, WebView2, CPU, RAM, almacenamiento, resolución y plan de energía.

1. Abre el dashboard de producción local y comprueba historial, filtro, cronología, vídeo de fichero y exportación. Usa una única copia sintética al comparar dos builds.
2. Mide el arranque del producto y repite la apertura con la caché del sistema activa. Registra desde la orden hasta contenido utilizable y conserva las muestras individuales.
3. En reposo y al restaurar un histórico, registra CPU y memoria del host y sus auxiliares, incluido el Worker local. Indica si las páginas compartidas se han deduplicado.
4. Si hay una regresión percibida de fluidez, registra los intervalos de animación y usa el diagnóstico de Windows para distinguir cuadros presentados de callbacks.

El ensayo de laboratorio permite decidir la arquitectura. Una ejecución en el equipo destino complementa la verificación de la distribución cuando cambien el runtime, el empaquetado o el hardware de referencia.
