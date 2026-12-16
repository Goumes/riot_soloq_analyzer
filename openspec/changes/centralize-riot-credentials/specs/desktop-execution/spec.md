# Spec Delta

## MODIFIED Requirements

### Requirement: Aislamiento del host y de los perfiles

El host SHALL restringir las operaciones a orígenes, procesos y capacidades autorizados. Los datos y las credenciales de un perfil SHALL quedar fuera de las operaciones de otro. El recorrido de escritorio SHALL limitar sus conexiones de producto al servicio autorizado de sincronización, a su proveedor de identidad y a las rutas autorizadas de Riot y OpenAI.

#### Scenario: Restringir origen y capacidades

- **WHEN** la interfaz intenta una navegación, una apertura de ventana o una operación nativa fuera de sus permisos
- **THEN** el host rechaza la operación

#### Scenario: Acceder al almacén desde otro cliente local

- **WHEN** otro cliente local alcanza el puerto del candidato sin la credencial de la ejecución, incluso si declara el origen autorizado
- **THEN** el servicio rechaza la petición antes de consultar o modificar el almacén
- **AND** el host transmite la credencial exclusivamente al origen local asignado a la aplicación

#### Scenario: Separar perfiles en el equipo

- **WHEN** dos perfiles tienen el mismo identificador de partida o de nota
- **THEN** la revisión, el Coach y la exportación recuperan únicamente las relaciones del perfil autorizado
- **AND** la interfaz, las copias y los logs excluyen las credenciales de proveedores

### Requirement: Sincronización privada con Riot

El escritorio SHALL sincronizar mediante la API oficial de Riot con una credencial autorizada para su modo de uso. El canal de grupo SHALL utilizar el servicio de sincronización con una sesión de SoloQ Lab. El instalador del grupo SHALL permitir una alta y una sincronización completas sin introducir, transportar ni almacenar la clave de Riot. La clave de Riot para el modo personal SHALL permanecer en el proceso de confianza y quedar fuera de los binarios, la interfaz, los registros y las copias del perfil. Los tokens de sesión SHALL quedar en el entorno de confianza que los utiliza y fuera de la interfaz, registros y copias.

#### Scenario: Sincronizar y retomar con el mismo perfil

- **WHEN** se vincula una cuenta autorizada y se sincronizan rango, partidas y cronologías
- **THEN** el perfil conserva el progreso confirmado
- **AND** tras una interrupción o un límite temporal se puede retomar desde ese progreso sin duplicar partidas

#### Scenario: Sincronizar en una instalación limpia

- **WHEN** una persona invitada inicia sesión desde una instalación limpia y vincula su Riot ID
- **THEN** puede descargar su rango, partidas y cronologías sin configurar una clave de Riot

#### Scenario: Actualizar una instalación con historial

- **WHEN** una instalación del grupo reemplaza a una versión anterior con un perfil existente
- **THEN** preserva la consulta local y la restauración de los datos existentes y usa la sesión de SoloQ Lab para sincronizaciones posteriores
- **AND** una sesión caducada o revocada impide sincronizar y permite abrir el histórico guardado
