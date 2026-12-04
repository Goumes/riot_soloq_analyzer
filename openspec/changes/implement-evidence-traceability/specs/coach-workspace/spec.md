## ADDED Requirements

### Requirement: Procedencia verificable de observaciones del coach

El Coach SHALL asociar las observaciones estructuradas con fuentes versionadas accesibles al turno y pertenecientes al perfil activo. El visor SHALL identificar si cada fuente corresponde a un dato de Riot, un indicador calculado, una declaración del jugador o material público, y mostrar su cobertura y contexto cuando estén disponibles.

#### Scenario: Abrir el soporte de una observación cuantitativa

- **WHEN** la respuesta cita un indicador válido calculado para dos muestras
- **THEN** el visor recupera su definición, unidad, muestras, cobertura y versión usada en el turno.

#### Scenario: Fuente ajena, fabricada o posterior al turno

- **WHEN** una observación enumera una fuente que el turno no recibió o que pertenece a otro perfil
- **THEN** el visor indica que el respaldo está sin verificar y el servidor impide publicar un enlace con esa referencia.

#### Scenario: Corrección posterior de la cronología

- **WHEN** se modifica una cronología usada por un turno ya guardado
- **THEN** la consulta del turno conserva la versión histórica y el estado de la fuente refleja que existe una versión más reciente.
