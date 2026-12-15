# Arquitectura de SoloQ Lab

## Producto Windows y estado actual

El primer producto es local y privado. Tauri aloja React en WebView2, con TypeScript para el dominio analítico y Rust para los límites nativos. La instalación es autoridad de sus perfiles y conserva la revisión de los datos descargados sin red. Las conexiones del recorrido inicial se limitan a Riot y OpenAI. La elección del contenedor está aceptada. El candidato persistente usa un servicio local Node y SQLite. El empaquetado y los presupuestos del producto se validan en Windows. [ADR 0003](adr/0003-escritorio-tauri.md) · [Cambio de integración](../openspec/changes/archive/2026-12-12-integrate-tauri-desktop/design.md).

El [lanzador de desarrollo](desktop-local.md) ejecuta la API Worker en loopback. La compilación optimizada de prueba usa Miniflare, D1 en memoria, perfil de WebView temporal y tráfico saliente del Worker bloqueado. El host restringe navegación, ventanas, permisos y herramientas de desarrollo. Entorno, usuario del sistema, autorización del servicio y pertenencia al perfil son fronteras distintas. Loopback por sí solo permite que otros procesos locales alcancen el puerto. El instalador requiere validar la autorización de clientes, el cierre del árbol de procesos y el aislamiento de datos antes de usar perfiles reales.

## Persistencia y compatibilidad

- **Escritorio.** Node sirve el mismo bundle y la misma API que el Worker, con transacciones SQLite locales. El candidato conserva perfiles en `%LOCALAPPDATA%\SoloQ Lab\candidate\profile.sqlite` y restaura copias v3. El host y el lanzador limitan la apertura del servicio mediante una credencial efímera y un único escritor por instalación. La comparación con Miniflare y D1 y los procedimientos de ejecución documentan requisitos, muestras y recuperación. [Evidencia Windows](../openspec/changes/archive/2026-12-12-integrate-tauri-desktop/tasks.md#evidencia-y-continuidad) · [Candidato local](desktop-local.md#candidato-persistente-en-windows-x64).
- **Worker web.** El adaptador D1 actual guarda partidas y snapshots en bloques de 512 KiB. La publicación de la partida y los bloques es atómica. Miniflare permite ejecutar ese contrato localmente, sin cuenta remota. [Almacén](../web/lib/server/payload-store.ts) · [Contrato vigente](../openspec/specs/private-data-persistence/spec.md).
- **Datos legados.** La migración 0004 incorpora `payload_parts` y preserva referencias a los objetos R2 antiguos. El lector actual necesita los detalles en su formato de almacenamiento. Para recuperar un perfil legado, exportar v3 desde un entorno con acceso a los objetos de origen e importar los detalles disponibles en un almacén compatible. R2 se limita a ese papel histórico. [Contrato v3](contracts/analysis-domain-v3.md) · [Prueba de migración](../web/tests/data-migration-contract.test.ts).
- **Intercambio.** v3 contiene datos y vínculos del perfil y excluye credenciales. La restauración se verifica con la misma cuenta, relaciones completas e interrupciones. El primer hito prueba copias compatibles dentro de los límites vigentes. El servicio SQLite local admite además copias v4 con segmentos verificados, reanudación tras un corte de conexión y publicación atómica. [Formato y límites](../openspec/changes/archive/2026-12-12-restore-large-profile-histories/design.md). La sincronización entre instalaciones queda diferida.

## Proveedores y límites de confianza

La API oficial de Riot se invoca desde el proceso de confianza. Para el candidato Windows queda pendiente acreditar el esquema autorizado para uso individual y para el grupo, y guardar la credencial mediante protección del sistema. Permanecerá fuera de WebView, instalador, copias y registros. Si el régimen autorizado exige custodiar una clave común fuera del PC, esa decisión se revisa antes de compartir el paquete. Los ensayos de ingestión y reanudación vigentes usan transporte simulado.

## Coach y cuenta personal

El puente Python integra Codex app-server localmente. El puente gestiona catálogo, esfuerzo, cuotas y la sesión personal. Los callbacks locales exigen autenticación y se comprueba su correspondencia con perfil, conversación y turno. La integración Windows debe verificar autenticación mediante el navegador del sistema, recuperación de conversación y un turno real con evidencia local. El turno acepta únicamente el contexto autorizado del perfil. Las mutaciones delegadas quedan sujetas a la [confirmación y atomicidad](../openspec/specs/coach-workspace/spec.md#propuestas-y-cambios-de-objetivos-del-coach).

En la web alojada, identidad del espacio y autorización para usar la cuenta de ChatGPT son permisos independientes. El modo alojado comunica la indisponibilidad del Coach hasta que exista esa integración. [Contrato del puente](../openspec/specs/coach-bridge/spec.md).

## Prototipo web y PWA

La implementación web React/Vite usa un Worker y D1. La API verifica tokens firmados y pertenencia, exige origen para escrituras alojadas, aplica `private, no-store` y limita recursos mediante CSP. La prueba integral con dos identidades emula Cloudflare Access. Habilitar rutas en producción requiere acreditar identidad, invitación, aislamiento y recuperación con el proveedor autorizado. El laboratorio [PWA](../experiments/desktop-pwa/README.md) acreditó la reapertura offline de contenido sintético y la recuperación tras una actualización incompleta. Web alojada, móvil y PWA quedan diferidos. [Guía histórica](releases.md) · [Seguridad alojada pendiente](../openspec/changes/harden-security/tasks.md).

## Distribución y operación

El instalador de prueba se verifica en una cuenta estándar Windows x64, con actualización, recuperación del perfil y procedencia por SHA y SHA-256. El flujo de hitos promoverá esos mismos bytes mediante tag autorizado y destino privado. Los checks `soloq-ci` y `specs` se activan en los rulesets tras acreditar su comportamiento en GitHub. La elección del destino y la validación de la política de firma siguen en la puerta de entrega. [Plan de CI y distribución](../openspec/changes/streamline-desktop-delivery/tasks.md).
