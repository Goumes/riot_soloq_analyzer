## ADDED Requirements

### Requirement: Argumentos para consultar ejemplos de un patrón

En un turno activo, el puente Python y el servidor TypeScript SHALL aceptar una solicitud `get_pattern_examples` con un `pattern` igual a `fights`, `deaths`, `late_deaths` u `objectives` y un `limit` opcional expresado como entero JSON de 1 a 5, ambos inclusive. El servidor SHALL usar un límite de tres si se omite. Ambos validadores SHALL rechazar un patrón ausente o desconocido, campos adicionales y límites incompatibles.

#### Scenario: Consultar los patrones admitidos

- **WHEN** un turno consulta cada uno de los patrones admitidos con argumentos compatibles y cinco partidas elegibles
- **THEN** el servidor conserva el patrón solicitado y devuelve tres entradas de partidas elegibles si se omite el límite, o el número solicitado de entradas si se indica un límite válido. Cada entrada puede contener cero o más momentos.

#### Scenario: Rechazar argumentos incompatibles

- **WHEN** una solicitud carece de patrón, contiene un patrón desconocido o un campo adicional, o el límite es fraccionario, de otro tipo o queda fuera de 1 a 5
- **THEN** la validación de Python rechaza la solicitud y el manejador TypeScript devuelve un error de validación.
