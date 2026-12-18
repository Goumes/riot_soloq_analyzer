# Tasks

## 1. Definir el acceso y la operación

- [ ] 1.1 Elegir destino, gestor de secretos y autorización por instalación para un servicio HTTPS independiente. Probar alta automática local, autorización del operador y revocación en un entorno aislado con dos miembros y una identidad ajena.
- [ ] 1.2 Acreditar el esquema de credencial para el grupo. Registrar el tipo de credencial permitido, el responsable de custodiarla y el alcance autorizado para el producto. Rotar la clave antes de abrir el acceso al grupo.

## 2. Implementar el servicio y el cliente

- [x] 2.1 Implementar operaciones tipadas de Account-V1, League-V4 y Match-V5 con validación de entradas, ruteo cerrado y cuotas compartidas. Verificar con transporte de Riot sintético que identidades ajenas, instalaciones revocadas, solicitudes fuera del contrato y un miembro válido que solicita recursos autorizados sólo a otro miembro producen cero consultas a Riot. Probar límite compartido y reanudación tras un 429 con sincronizaciones concurrentes.
- [ ] 2.2 Integrar el acceso automático sin registro ni inicio de sesión en Windows. Verificar instalación limpia sin una clave local, actualización de un perfil previo, revocación y apertura del histórico sin red. Confirmar que rango, partidas y cronologías mantienen su equivalencia con el contrato de ingesta.
- [ ] 2.3 Usar canarios sintéticos para comprobar exclusión de secretos en Git, CI, respuestas, errores, copias, bloqueos de diagnóstico e instalador. Probar la rotación en el backend sin recompilar el cliente y registrar sólo el resultado y la referencia de la versión desplegada.

## 3. Acreditar la entrega

- [ ] 3.1 Ejecutar una sincronización autorizada en el destino real desde una compilación de ensayo sin tag de entrega con la clave instalada directamente en el gestor de secretos. Verificar la denegación de una identidad ajena sin conservar credenciales ni datos de los jugadores en la evidencia.
- [ ] 3.2 Integrar y revisar el cambio. Registrar el SHA, entorno y resultado de las pruebas, incorporar los deltas y retomar el tag definitivo en [`streamline-desktop-delivery`](../streamline-desktop-delivery/tasks.md#4-publicar-por-hitos).

- **Continuidad.** El responsable autorizó preparar el candidato definitivo y luego eligió custodiar la clave en el backend del grupo. La preparación del tag se retoma con el transporte integrado. Las pruebas locales pueden avanzar con claves sintéticas mientras se configura el destino autorizado.

- **Destino y acceso.** Cloudflare Workers con Durable Objects SQLite. El ensayo previo de Auth0 queda descartado por decisión del responsable. El Worker de ensayo sigue sin rutas ni secretos. La prueba aislada de autorización se completó con equipos simulados. Falta comprobar el alta protegida en Windows. [Operación](../../../docs/riot-sync-private.md).
- **Evidencia local de 2.1.** Con Node 22.23.4 y Wrangler 4.92.0, las pruebas sintéticas comprobaron autorización previa a Riot, pruebas de partida por instalación y cuenta, continuidad del acceso tras rotar el secreto y pausa compartida. El bundle sin desplegar ejecutado en Miniflare admitió 20 de 25 intentos simultáneos, aplazó los cinco restantes y conservó la pausa más larga y el alcance de las partidas. Los paquetes Windows, la rotación real y la exclusión de secretos del instalador de grupo siguen por acreditar.

- **Ensayo del 18 de diciembre.** Linux, Node 22.23.4, revisión `17538ce`, 269 pruebas web, 5 de repositorio, tipos, lint, build y OpenSpec superados. El Worker aislado actualizado a `fb7890d4-8fa0-482c-95c3-854c36125aad` incorpora la corrección de redirecciones sin rutas ni secretos. En el paquete corregido de Wrangler 4.92.0, Miniflare y Durable Objects SQLite permitieron dos equipos y bloquearon el acceso cruzado, el equipo ajeno y la revocación. Sólo tres consultas autorizadas alcanzaron el transporte sintético. Revisión privada [PR 9](https://github.com/Goumes/soloq-lab-private-releases/pull/9) integrada en `e2f00dc`. El responsable confirmó una Personal API Key. Quedan la rotación antes de la distribución y la prueba real sin tag.
