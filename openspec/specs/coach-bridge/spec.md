## Purpose

Conectar de forma local la aplicación con la sesión personal de ChatGPT, comunicar el estado real del proveedor y conservar los resultados del turno para su recuperación.

## Requirements

### Requirement: Frontera privada del puente local

El puente SHALL escuchar en una dirección loopback y exigir el secreto de emparejamiento para operaciones privadas. La aplicación SHALL restringir las llamadas de herramientas y de finalización al modo local y verificar su autenticación.

#### Scenario: Consultar estado del puente

- **WHEN** el servidor local consulta el estado usando el host permitido y el secreto de emparejamiento
- **THEN** obtiene el estado del proveedor y el catálogo disponible sin recibir sus credenciales personales.

#### Scenario: Rechazar una solicitud improcedente

- **WHEN** llega una solicitud privada con un secreto incorrecto, host no permitido u origen explícito distinto del de la aplicación
- **THEN** el puente responde con un error de autorización o de origen y no ejecuta la operación.

#### Scenario: Descartar una llamada de un turno finalizado

- **WHEN** el puente envía una llamada autenticada de herramienta con un identificador de ejecución que ya no es el activo para esa conversación
- **THEN** el servidor rechaza la llamada por conflicto.

### Requirement: Modelos y esfuerzo procedentes del proveedor

La selección local SHALL usar el catálogo que devuelve la sesión personal. Si una selección explícita de modelo o esfuerzo deja de estar disponible, la aplicación SHALL comunicar el motivo y permitir corregir la selección antes de iniciar la inferencia.

#### Scenario: Usar modelo y esfuerzo compatibles

- **WHEN** la sesión ofrece el modelo y el esfuerzo seleccionados
- **THEN** el nuevo turno solicita ese modelo y ese esfuerzo.

#### Scenario: Detectar una opción que caducó

- **WHEN** el jugador intenta enviar una pregunta con un modelo que ya no figura en su catálogo
- **THEN** la aplicación devuelve un error recuperable antes de consumir el turno.

### Requirement: Estado y recuperación de una ejecución

El puente SHALL emitir el estado del turno y persistir su resultado terminal. Una ejecución repetida con el mismo identificador SHALL quedar vinculada a la ejecución original.

#### Scenario: Recuperar el resultado tras perder el flujo

- **WHEN** el consumidor se desconecta del flujo y el proveedor completa el turno
- **THEN** la aplicación puede reconciliar el resultado a través del puente sin iniciar otra inferencia.

#### Scenario: Reiniciar el puente

- **WHEN** el puente se reinicia después de que algunas ejecuciones hayan terminado y otras sigan abiertas
- **THEN** conserva los resultados terminales y registra las ejecuciones sin terminar como interrumpidas.

### Requirement: Cuotas de la sesión local

La respuesta de uso SHALL reflejar las ventanas, disponibilidad y reinicios informados por el proveedor. La interfaz SHALL distinguir datos no disponibles y lecturas antiguas de porcentajes confirmados.

#### Scenario: Mostrar dos ventanas e impedir la invención de una tercera

- **WHEN** el proveedor informa dos ventanas independientes y deja otro límite sin informar
- **THEN** la aplicación presenta las dos ventanas por separado y señala el límite restante como desconocido.

#### Scenario: Fallar una actualización de cuota

- **WHEN** falla la actualización de la lectura de uso después de una consulta anterior exitosa
- **THEN** la aplicación conserva la lectura anterior marcada como antigua.

### Requirement: Disponibilidad del coach alojado

Mientras la aplicación alojada carezca de autorización de proveedor, el espacio SHALL presentar un estado de coach no disponible y una explicación de la integración pendiente. Un perfil autorizado SHALL poder consultar su historial guardado.

#### Scenario: Abrir el coach alojado sin autorización de proveedor

- **WHEN** un jugador autorizado para su espacio consulta el estado del coach o intenta iniciar una sesión en la web alojada
- **THEN** la aplicación presenta el bloqueo de la autorización del proveedor y permite consultar las conversaciones guardadas del perfil.

### Requirement: Argumentos para consultar ejemplos de un patrón

En un turno activo, el puente Python y el servidor TypeScript SHALL aceptar una solicitud `get_pattern_examples` con un `pattern` igual a `fights`, `deaths`, `late_deaths` u `objectives` y un `limit` opcional expresado como entero JSON de 1 a 5, ambos inclusive. El servidor SHALL usar un límite de tres si se omite. Ambos validadores SHALL rechazar un patrón ausente o desconocido, campos adicionales y límites incompatibles.

#### Scenario: Consultar los patrones admitidos

- **WHEN** un turno consulta cada uno de los patrones admitidos con argumentos compatibles y cinco partidas elegibles
- **THEN** el servidor conserva el patrón solicitado y devuelve tres entradas de partidas elegibles si se omite el límite, o el número solicitado de entradas si se indica un límite válido. Cada entrada puede contener cero o más momentos.

#### Scenario: Rechazar argumentos incompatibles

- **WHEN** una solicitud carece de patrón, contiene un patrón desconocido o un campo adicional, o el límite es fraccionario, de otro tipo o queda fuera de 1 a 5
- **THEN** la validación de Python rechaza la solicitud y el manejador TypeScript devuelve un error de validación.

### Requirement: Correlación autenticada de callbacks del puente

El servicio SHALL comprobar que cada callback autorizado del puente local coincide con el perfil, la conversación y el turno que lo originaron. Los callbacks repetidos SHALL producir un solo efecto persistente.

#### Scenario: El callback no coincide con el turno

- **WHEN** una solicitud autenticada del puente indica una conversación o un turno distinto del autorizado
- **THEN** el callback se rechaza y conserva el resultado y contexto de la conversación

#### Scenario: Se repite un callback válido

- **WHEN** el puente entrega dos veces el resultado del mismo turno autorizado
- **THEN** se conserva un solo resultado persistente del turno
