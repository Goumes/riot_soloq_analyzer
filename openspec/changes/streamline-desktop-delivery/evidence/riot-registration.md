# Registro de SoloQ Lab y credencial para el grupo privado

El 15 de diciembre de 2026 el responsable consultó su Developer Portal y comunicó los siguientes datos de SoloQ Lab.

| Campo | Valor comunicado |
|---|---|
| App ID | `899818` |
| Estado | `Approved` |
| Product Group | `Default Group` |
| Product Game Focus | League of Legends |
| Product URL | Campo vacío en la información aportada |
| Límites de la aplicación | 20 solicitudes por segundo y 100 solicitudes por dos minutos |

La referencia `App ID 899818 · Approved` completa la evidencia de `riotRegistration`. Los datos comunicados no detallan `riotCredentialScheme`. El portal ofrece claves personales para uso propio y comunidades privadas reducidas dentro del registro del proyecto. [Registro y tipos de claves](https://developer.riotgames.com/docs/portal#api-keys).

El responsable debe regenerar la credencial que apareció en el chat y sustituirla donde estuviera configurada. La credencial de reemplazo se introduce directamente en el equipo autorizado y queda fuera de chats, Git, CI y del acta.

## Custodia decidida para el grupo

El responsable decidió custodiar la clave de Riot en el backend de SoloQ Lab y autorizar cada instalación sin registro ni inicio de sesión. La clave queda fuera del repositorio y de la instalación. [Propuesta de implementación](../../centralize-riot-credentials/proposal.md). El 18 de diciembre de 2026 el responsable confirmó que la credencial del producto es una Personal API Key. La [política del portal](https://developer.riotgames.com/docs/portal#personal-api-keys) contempla una comunidad privada reducida. El responsable gestiona la clave exclusivamente en el backend del producto. Se excluyen el acceso público, pruebas abiertas y distribución de la clave.

## Esquema local evaluado para el candidato personal

- **Producto** · SoloQ Lab, aplicación Windows x64, gratuita, de análisis de partidas de League of Legends después de jugarlas. Su audiencia inicial es un grupo privado pequeño con acceso controlado al instalador.
- **Datos y API** · La persona elige su cuenta por Riot ID. El proceso local usa HTTPS para consultar Account-V1, League-V4 y Match-V5. El perfil conserva en SQLite el rango, las partidas, sus cronologías y las notas del jugador.
- **Custodia propuesta** · El operador autorizado configura la credencial en su propia instalación. Windows la protege mediante DPAPI para su cuenta y el proceso local la usa para solicitudes HTTPS limitadas a las rutas de Riot. El instalador y las copias del perfil se generan sin claves. La ventana WebView2 recibe los datos de las partidas. Los miembros del grupo requieren el esquema de credencial que Riot autorice para este producto. [Política de seguridad de Riot](https://developer.riotgames.com/docs/lol#developer-api-policy_security).
- **Confirmación solicitada** · Indicar si este canal y la configuración local de una credencial por operador son adecuados para el registro y qué titularidad se admite para las credenciales de los miembros. Si Riot exige custodiar una sola clave del producto, el diseño deberá protegerla en un servicio del responsable antes de distribuir.

## Evidencia para el acta de 4.2

Registrar `riotCredentialScheme` como Personal API Key del responsable de SoloQ Lab para uso propio y grupo privado pequeño, bajo custodia del backend. La confirmación del tipo procede del responsable y el alcance de la documentación del portal. Antes de abrir el canal, acreditar sustitución de la clave expuesta, sincronización real y aceptación de los bytes.
