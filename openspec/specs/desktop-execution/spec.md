# desktop-execution Specification

## Purpose

Permitir que el candidato de escritorio de SoloQ Lab para uso personal en Windows sincronice con Riot, consulte el entrenamiento local sin red y conecte el Coach con la cuenta personal de ChatGPT.

## Requirements

### Requirement: Aplicación de uso personal en Windows

El candidato SHALL funcionar en Windows x64 para uso personal. SHALL ejecutar localmente la interfaz y el servicio de datos. El entorno de verificación SHALL quedar aislado del desarrollo y del uso personal.

#### Scenario: Probar una compilación optimizada

- **WHEN** la persona ejecuta la compilación optimizada de verificación en Windows
- **THEN** la ventana abre la aplicación con su servicio aislado y permite revisar y exportar el perfil sintético
- **AND** la ejecución utiliza exclusivamente credenciales y datos de prueba cuando correspondan

#### Scenario: Arrancar y cerrar el candidato

- **WHEN** la persona abre el candidato preparado en Windows y después cierra su ventana
- **THEN** la revisión usa el servicio local del candidato
- **AND** al cerrar la aplicación se cierran los auxiliares que inició

### Requirement: Aislamiento del host y de los perfiles

El host SHALL restringir las operaciones a orígenes, procesos y capacidades autorizados. Los datos y las credenciales de un perfil SHALL quedar fuera de las operaciones de otro. El recorrido de escritorio SHALL limitar sus conexiones de producto al servicio autorizado de sincronización y a las rutas autorizadas de Riot y OpenAI.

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

### Requirement: Historial disponible sin red

La instalación SHALL ser la autoridad de sus perfiles y SHALL poder consultar y recuperar los datos de entrenamiento guardados en el equipo sin depender de un servicio alojado de SoloQ Lab. SHALL aceptar copias v3 compatibles dentro de los límites publicados.

#### Scenario: Reabrir un perfil sin conexión

- **WHEN** la persona cierra la aplicación tras sincronizar y la reabre sin conexión
- **THEN** puede consultar el rango guardado, el historial y la evidencia ya descargada de una partida

#### Scenario: Restaurar una copia compatible

- **WHEN** la persona restaura una copia compatible en el entorno local
- **THEN** conserva los datos y relaciones del perfil y puede abrir la evidencia restaurada sin conexión

#### Scenario: Interrumpir una escritura local

- **WHEN** se interrumpe el proceso durante una transacción de escritura
- **THEN** el reinicio recupera los datos confirmados y descarta la escritura incompleta

#### Scenario: Mostrar los recursos públicos de una partida guardada

- **WHEN** la persona revisa una partida y los recursos de su parche están disponibles en Data Dragon
- **THEN** el WebView carga sus catálogos e imágenes desde el servicio local y el servicio consulta solo las rutas públicas autorizadas de Riot sin credenciales
- **AND** una reapertura sin red muestra los recursos ya guardados y conserva la revisión con alternativas para los recursos ausentes

### Requirement: Sincronización privada con Riot

El escritorio SHALL sincronizar mediante la API oficial de Riot con una credencial autorizada para su modo de uso. La clave de Riot SHALL permanecer en el proceso de confianza que la utiliza y quedar fuera de los binarios, la interfaz, los registros y las copias del perfil.

#### Scenario: Sincronizar y retomar con el mismo perfil

- **WHEN** se vincula una cuenta autorizada y se sincronizan rango, partidas y cronologías
- **THEN** el perfil conserva el progreso confirmado
- **AND** tras una interrupción o un límite temporal se puede retomar desde ese progreso sin duplicar partidas

### Requirement: Coach con cuenta personal de ChatGPT

El escritorio SHALL permitir el inicio y cierre de sesión de la cuenta personal de ChatGPT mediante el proveedor oficial. SHALL limitar los datos enviados al contexto necesario del perfil para la consulta.

#### Scenario: Completar un turno con evidencia local

- **WHEN** la persona inicia sesión y pide al Coach revisar una partida de su historial
- **THEN** el turno finalizado referencia evidencia del perfil local
- **AND** la credencial de ChatGPT queda bajo el control del proveedor local y fuera de la interfaz y las copias
- **AND** las escrituras delegadas que carezcan de confirmación verificable quedan indisponibles en el primer canal privado

#### Scenario: Recuperarse de una interrupción del Coach

- **WHEN** el turno se interrumpe o la persona cierra sesión en ChatGPT
- **THEN** el estado se muestra como interrumpido o desconectado según corresponda y el historial local sigue disponible

### Requirement: Sincronización por instalación del canal de grupo

El instalador del grupo SHALL permitir vincular y sincronizar sin registro ni inicio de sesión. Las credenciales de instalación SHALL quedar en el entorno de confianza que las utiliza y fuera de la interfaz, registros y copias. La sincronización del grupo SHALL utilizar el servicio autorizado con autorización individual y revocable por instalación.

#### Scenario: Sincronizar en una instalación limpia

- **WHEN** una persona usa una instalación limpia autorizada y vincula su Riot ID
- **THEN** puede descargar su rango, partidas y cronologías sin configurar una clave de Riot

#### Scenario: Actualizar una instalación con historial

- **WHEN** una instalación del grupo reemplaza a una versión anterior con un perfil existente
- **THEN** preserva la consulta local y la restauración de los datos existentes y usa la autorización del equipo para sincronizaciones posteriores
- **AND** una autorización ausente o revocada impide sincronizar y permite abrir el histórico guardado
