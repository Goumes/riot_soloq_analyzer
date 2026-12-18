## 1. Recorrido de revisión

- [ ] 1.1 Reproducir con `web/e2e/evolution.spec.ts` y `web/e2e/ux.spec.ts` el recorrido actual desde un indicador filtrado. Registrar dónde se pierde foco, cobertura o contexto y contrastar el cero con la ausencia usando la muestra de `stabilize-profile-core`.
- [ ] 1.2 Entregar el recorrido desde Evolución hasta el contexto de partida y Plan con los valores del catálogo. Probar cierre, Atrás, enlace directo y recarga mediante Chromium. Verificar indicador, filtros y foco al regresar.
- [ ] 1.3 Cambiar de perfil durante una carga con IDs coincidentes. Verificar en `web/e2e/profiles.spec.ts` que una respuesta tardía conserva el perfil nuevo y que el retorno queda dentro de su contexto.

## 2. Verificación

- [ ] 2.1 Probar recuperación de foco, lector de pantalla, contraste, navegación con teclado, estados vacío/cero y conservación de filtros en una ventana Windows con WebView2 y fixtures sintéticos. Comprobar alternativa textual, zoom 200 % y vídeo local en el recorrido. Reutilizar las comprobaciones Chromium en desarrollo; validar móvil, tablet y VOD externos al retomar ese alcance.
