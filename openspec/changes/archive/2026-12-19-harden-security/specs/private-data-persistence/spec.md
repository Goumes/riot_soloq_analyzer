## ADDED Requirements

### Requirement: Autorización y minimización de datos privados

Cada operación web de acceso a datos privados SHALL verificar la identidad y pertenencia del perfil antes de recuperar o mutar datos. Los errores y registros operativos SHALL excluir credenciales y contenido privado.

#### Scenario: Perfil ajeno en una operación autenticada

- **WHEN** una persona autenticada solicita contenido privado, una mutación o una exportación con el identificador de un perfil ajeno
- **THEN** el sistema rechaza la operación sin recuperar ni revelar el contenido privado, incluso si un identificador de recurso coincide con el de un perfil propio

#### Scenario: Rechazo de un proveedor externo

- **WHEN** un proveedor rechaza una solicitud y su respuesta contiene información de autenticación
- **THEN** la aplicación devuelve un error acotado sin copiar la información de autenticación al cliente ni a registros operativos
