# Registro de SoloQ Lab y credencial para el grupo privado

El repositorio acredita la integración técnica con Riot. El identificador del producto, su estado en el Developer Portal y la autorización del esquema para el grupo privado requieren el registro del responsable. Una clave de desarrollo usada en el ensayo personal no acredita ese esquema. El portal ofrece claves personales para uso propio y comunidades privadas reducidas dentro del registro del proyecto. [Registro y tipos de claves](https://developer.riotgames.com/docs/portal#api-keys).

## Información para el registro

- **Producto** · SoloQ Lab, aplicación Windows x64, gratuita, de análisis de partidas de League of Legends después de jugarlas. Su audiencia inicial es un grupo privado pequeño con acceso controlado al instalador.
- **Datos y API** · La persona elige su cuenta por Riot ID. El proceso local usa HTTPS para consultar Account-V1, League-V4 y Match-V5. El perfil conserva en SQLite el rango, las partidas, sus cronologías y las notas del jugador.
- **Custodia propuesta** · El operador autorizado configura la credencial en su propia instalación. Windows la protege mediante DPAPI para su cuenta y el proceso local la usa para solicitudes HTTPS limitadas a las rutas de Riot. El instalador y las copias del perfil se generan sin claves. La ventana WebView2 recibe los datos de las partidas. Los miembros del grupo requieren el esquema de credencial que Riot autorice para este producto. [Política de seguridad de Riot](https://developer.riotgames.com/docs/lol#developer-api-policy_security).
- **Confirmación solicitada** · Indicar si este canal y la configuración local de una credencial por operador son adecuados para el registro y qué titularidad se admite para las credenciales de los miembros. Si Riot exige custodiar una sola clave del producto, el diseño deberá protegerla en un servicio del responsable antes de distribuir.

## Evidencia para el acta de 4.2

Registrar la referencia del producto y el estado que muestra el portal, junto con la confirmación del esquema, su alcance y la fecha. Guardar únicamente la referencia y el dictamen. Si el responsable ya dispone de esa aprobación, basta con esos datos para completar los campos `riotRegistration` y `riotCredentialScheme` del acta privada.
