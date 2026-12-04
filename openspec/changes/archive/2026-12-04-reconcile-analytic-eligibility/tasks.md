## 1. Regresión

- [x] 1.1 Reproducir con `riot-parity.json` el frame movido a 15:16 y las secuencias derivadas después de invalidar la reconciliación. Incluir respaldo con CS/min −1 y participación 110 %, y controles de cero, ausencia y límites ±15/±16 s.

## 2. Paridad entre consumidores

- [x] 2.1 Aplicar una única regla en Evolución, comparación personal, contextos y paquete del Coach. Comprobar `n`, media y exclusiones con la misma muestra desde su entrada normal.
- [x] 2.2 Ejecutar pruebas de normalizador y navegador que confirmen el mismo criterio en el detalle y el Coach, incluidos datos v3 y explicación del marcador disponible.

La prueba con `riot-parity.json` reprodujo el punto 15:16 contabilizado por el Coach antes del cambio. Después, Evolución, comparación personal, contexto y paquete coinciden en los valores compartidos. Las pruebas conservan 0, diferenciales firmados y ±15 s, y excluyen ±16 s, los dominios inválidos y la evidencia ausente.

Pasaron typecheck, lint, 244 pruebas web y cinco pruebas de repositorio. La build de producción pasó los dos recorridos dirigidos en Chromium con Worker local. El E2E importa un perfil v3 con una cronología reconciliada y dos discrepancias de marcador, comprueba los candidatos en la ficha y en el paquete real, y verifica que el marcador y la cronología siguen accesibles. La revisión independiente comprobó la proyección, la reconciliación de KDA y sus correcciones finales sin bloqueantes.
