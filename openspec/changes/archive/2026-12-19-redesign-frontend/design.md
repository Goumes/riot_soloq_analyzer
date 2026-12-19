## Context

React comparte los cálculos del dominio con el servidor y carga secciones por rutas de aplicación. Hay enlaces a un minuto de la partida, filtros por perfil y pruebas de navegación en Chromium.

## Decisions

- Reutilizar `openMatch`, `closeMatch` y la navegación por hash de `lab-app.tsx`. Conservar la selección por perfil y descartar el destino de retorno cuando deje de pertenecer al perfil activo. El primer incremento abre evidencia desde Evolución y recupera los filtros y el foco al regresar. El siguiente aplica el mismo contrato al detalle de partida y Plan y comprueba que la evidencia pertenece al mismo objetivo.
- Mostrar unidad, periodo y cobertura a partir de los datos ya calculados. Proporcionar una representación textual o tabular de cada comparación intervenida y codificar los estados con texto visible.
- Reutilizar primitivas de foco y navegación. Verificar teclado, nombres accesibles, zoom y redimensionado en los componentes modificados, con pruebas sobre datos sintéticos comparables y no comparables.

## Risks / Trade-offs

Los gráficos, los enlaces y los perfiles pueden cambiar de estado en paralelo. Las pruebas deben atravesar la entrada normal de la aplicación compartida en Chromium y el candidato Windows en WebView2 y conservar la selección de cuenta y filtros durante cambios de vista y recargas.
