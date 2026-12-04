## 1. Estados y concurrencia

- [x] 1.1 Modelar resultados, cobertura y transiciones usando los contratos vigentes. Reproducir el solapamiento entre la comprobación de actualización activa y la publicación de una importación.
- [x] 1.2 Implementar etapas y publicación con una regla de coordinación por perfil. Cubrir la caducidad de la concesión y las pausas de Riot.

## 2. Verificación

- [x] 2.1 Probar de forma determinista reanudación, concurrencia, datos ausentes y conservación de referencias y cronologías, con adaptador de Riot simulado y SQLite de pruebas.

## Evidencia

- La prueba de una importación preparada antes de la actualización reprodujo el recuento incorrecto de partidas nuevas con el código anterior. Las pruebas actuales verifican las dos intercalaciones de publicación y conservan la cronología, su procedencia, la nota de evento, la revisión y la sesión. También fuerzan conflictos durante los tres intentos y verifican que ambas operaciones puedan retomarse.
- Las pruebas SQLite inyectan un fallo después de escribir los bloques y la partida del segundo resultado. Confirman la reversión de ese resultado y reanudan desde el cursor confirmado. Cubren la concesión caducada, la lectura del cursor después de adquirir una concesión, el límite de esperas ante Riot no disponible, `Retry-After` y la cobertura del descubrimiento vacío después de una importación.
- La migración 0005 conserva un trabajo parcial creado con 0004. La comprobación independiente con D1 en Miniflare conservó ambos catálogos al intercalar importaciones, rechazó una publicación con concesión caducada y confirmó conjuntamente la evidencia, el cursor y la cobertura tras readquirirla. La publicación con el reloj de SQLite que usa el Worker también se comprobó en Miniflare.
- `npm --prefix web test` aprobó las 240 pruebas, incluida la restauración de 1.001 partidas desde una copia v3. `npm run test:repository` aprobó cinco pruebas con autorización de Git. `npm run typecheck`, `npm run lint` y `npm run build` terminaron correctamente.
- `npm run test:e2e` aprobó los 28 escenarios en Chromium con una base D1 temporal. La suite completa prepara el modo del coach que requieren dos pruebas de perfiles que agotaron su espera al ejecutar solo el subconjunto de ficheros.
- La implementación se delegó mediante el lanzador nativo de Codex a `gpt-6.2-sol` con esfuerzo `high`. La revisión independiente y la integración se hicieron en la sesión principal.
