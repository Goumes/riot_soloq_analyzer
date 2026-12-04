# Perfiles de entrenamiento y acceso

## Purpose

Cada persona puede retomar su entrenamiento y mantener independientes sus cuentas de League of Legends. La identidad de acceso al espacio y la cuenta de Riot de un perfil cumplen funciones distintas.

## Requirements

### Requirement: Identidad del espacio privado

El servidor SHALL verificar la identidad del visitante antes de entregar contenido privado alojado. La verificación SHALL comprobar la firma, el emisor, la audiencia, la vigencia y el sujeto del token de usuario. El servidor SHALL identificar el espacio de manera estable mediante el emisor y el sujeto verificados.

#### Scenario: La misma persona reabre el entrenamiento

- **WHEN** la misma persona se autentica desde dos navegadores con el mismo emisor y sujeto válidos
- **THEN** ambos navegadores acceden al mismo espacio y pueden recuperar la selección y los datos guardados

#### Scenario: Identidad alojada inválida

- **WHEN** una solicitud de contenido privado alojado carece de token válido de usuario para el emisor y la audiencia configurados
- **THEN** el servidor deniega el acceso antes de entregar los datos privados

#### Scenario: Desarrollo local explícito

- **WHEN** el modo de desarrollo local está activado y la URL de la solicitud usa HTTP y loopback
- **THEN** el servidor utiliza el espacio local de desarrollo

### Requirement: Alta y selección de perfiles propios

La aplicación SHALL permitir crear un perfil con etiqueta y rol de entrenamiento, vinculado a una identidad de Riot resuelta con el Riot ID y la plataforma o recuperada de una copia de análisis compatible. SHALL limitar los perfiles disponibles a los del espacio autorizado, persistir la selección y aplicar cada operación a un perfil autorizado.

#### Scenario: Perfil vinculado

- **WHEN** una persona registra una cuenta de Riot válida o importa una copia compatible mediante el alta de un perfil
- **THEN** aparece un perfil vinculado a la cuenta con la etiqueta y el rol elegidos

#### Scenario: Cuenta duplicada en el mismo espacio

- **WHEN** se registra en el mismo espacio una identidad de Riot ya vinculada en esa plataforma
- **THEN** el alta se rechaza y conserva los perfiles existentes

#### Scenario: Selección ajena

- **WHEN** la persona indica un identificador de perfil de otro espacio en una selección o petición de datos
- **THEN** el servidor rechaza la petición y conserva la selección propia

### Requirement: Edición del entrenamiento

La aplicación SHALL actualizar conjuntamente la etiqueta del perfil y el rol de su contexto de entrenamiento.

#### Scenario: Cambio de etiqueta y rol

- **WHEN** una persona cambia la etiqueta y el rol de un perfil propio
- **THEN** el selector muestra la etiqueta nueva y las herramientas del perfil usan el rol guardado en el contexto
