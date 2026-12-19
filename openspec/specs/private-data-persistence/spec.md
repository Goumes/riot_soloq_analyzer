# Persistencia y copias privadas

## Purpose

Mantener el progreso de cada perfil entre sesiones, importar y exportar copias de análisis compatibles, y proteger la integridad y privacidad de los datos guardados.

Los escenarios que nombran D1 describen el adaptador vigente del Worker. El almacén del instalador Windows se acredita con los contratos de su cambio de integración.

## Requirements

### Requirement: Persistencia por perfil

La aplicación SHALL separar el historial, el rango, las notas, los objetivos, las sesiones, las conversaciones y las preferencias según el perfil autorizado. SHALL conservar sus relaciones al volver a cargar el espacio.

#### Scenario: Identificadores coincidentes en perfiles distintos

- **WHEN** dos perfiles guardan una partida o nota con el mismo identificador
- **THEN** cada perfil recupera únicamente sus propios datos y relaciones

#### Scenario: Dos observaciones de rango en el mismo instante

- **WHEN** un perfil guarda observaciones de dos colas con la misma fecha
- **THEN** se conservan las dos series diferenciadas al recuperar el historial

### Requirement: Importación compatible e idempotente

La aplicación SHALL validar la versión y los vínculos del documento antes de guardar una copia. SHALL aceptar el formato de análisis completo o historial v3 compatible con la cuenta del perfil y los límites de importación. SHALL deduplicar por identificador de partida, preservar la evidencia válida ya almacenada si la copia omite datos y mantener las notas y el estado de revisión existentes.

#### Scenario: Reimportación compacta de la misma cuenta

- **WHEN** se importa de nuevo una partida existente en un documento válido que carece de su cronología
- **THEN** existe un solo registro de partida y se conservan la cronología válida y las anotaciones anteriores

#### Scenario: Documento incompatible con el perfil

- **WHEN** una copia declara una versión incompatible, otra cuenta o plataforma, o incluye una nota que referencia un evento desconocido
- **THEN** se rechaza la importación sin reemplazar los datos guardados

### Requirement: Consistencia de partidas y detalle

La persistencia SHALL asociar cada registro de partida con un detalle legible del mismo perfil y publicar juntos los bloques del detalle y su referencia en D1.

#### Scenario: Fallo al publicar un detalle actualizado

- **WHEN** falla la operación de almacenamiento antes de completar el lote que publica una versión nueva de la partida
- **THEN** los datos anteriores siguen accesibles y la versión incompleta no queda seleccionada

#### Scenario: Payload privado con caracteres de varios bytes

- **WHEN** un carácter UTF-8 atraviesa límites de bloques de un detalle o instantánea
- **THEN** la lectura reconstruye los caracteres y el contenido original

### Requirement: Copia privada del perfil

La aplicación SHALL exportar los datos guardados del perfil autorizado en una copia de análisis versionada que incluya las partidas y su evidencia, el contexto, rango, notas, sesiones, conversaciones y preferencias disponibles. La copia SHALL excluir la configuración de credenciales del servidor y las credenciales de sesión de los proveedores externos.

#### Scenario: Exportación de un entrenamiento

- **WHEN** se solicita la copia de un perfil que contiene partidas, rango, notas, objetivos y conversaciones
- **THEN** la copia contiene sus datos y vínculos sin recuperar datos de otro perfil ni configuración de credenciales

### Requirement: Protección de respuestas y escrituras alojadas

La API SHALL desactivar el almacenamiento en caché de respuestas privadas y exigir el origen de la aplicación para las escrituras alojadas. SHALL rechazar cuerpos que excedan el límite del recurso aunque la solicitud no declare su longitud.

#### Scenario: Escritura con origen ajeno

- **WHEN** un navegador autenticado envía una modificación alojada sin el origen exacto de la aplicación
- **THEN** el servidor rechaza la escritura

#### Scenario: Cuerpo transmitido por encima de su límite

- **WHEN** una solicitud de importación transmite un cuerpo que supera el límite establecido para el recurso
- **THEN** el servidor rechaza la solicitud por tamaño antes de procesar el documento

### Requirement: Restauración de copias generadas

La aplicación SHALL admitir hasta 1.500 partidas en una copia completa v3 compacta, con un máximo de 25 MiB para la descarga y sujeta al presupuesto de la transacción. SHALL conservar el límite de 1.000 partidas por historial v3. La restauración SHALL conservar los datos y relaciones de la copia en el perfil autorizado.

#### Scenario: Copia que supera el límite de un historial

- **WHEN** el perfil genera una copia completa con 1.001 partidas y referencias a partidas de distintos lotes, dentro de los límites de bytes y escrituras
- **THEN** una restauración en un perfil compatible recupera los datos y referencias de ambos lotes

#### Scenario: Rechazo de una copia fuera de capacidad

- **WHEN** la copia completa supera el máximo de partidas, bytes o escrituras admitido
- **THEN** el servidor devuelve un error de capacidad sin emitir una copia truncada

#### Scenario: Mezcla de contexto en un perfil existente

- **WHEN** la copia completa incluye objetivos, hipótesis, historial o comentarios de coaching nuevos y registros con el mismo identificador que el perfil compatible
- **THEN** se añaden los registros nuevos, se conservan las versiones del perfil existentes y ninguna partida revisada se degrada a pendiente

#### Scenario: Referencias que impedirían restaurar

- **WHEN** los datos del perfil incluyen una anotación o conversación con una referencia que no se puede resolver en la propia copia
- **THEN** la exportación informa de la referencia inválida antes de emitir la descarga

#### Scenario: Fallo al restaurar la copia

- **WHEN** falla una escritura de la transacción de restauración
- **THEN** se informa del fallo y el perfil conserva el progreso anterior

### Requirement: Restauración de perfiles segmentados

El servicio SQLite local SHALL poder exportar y restaurar el perfil autorizado mediante una representación versionada dentro de límites publicados. La integridad SHALL comprobarse antes de publicar la restauración completa y el mismo segmento SHALL poder reenviarse sin duplicar registros.

#### Scenario: Interrupción y reintento

- **WHEN** se restaura una copia sintética que supera 1500 partidas y se interrumpe o modifica un segmento
- **THEN** el perfil queda en una versión consistente, un segmento manipulado se rechaza y el reintento con datos válidos recupera una copia equivalente

#### Scenario: Continuación de una transferencia interrumpida

- **WHEN** se vuelve a seleccionar la misma copia en el mismo perfil tras interrumpir su transferencia
- **THEN** el servicio local vuelve a verificar el manifiesto y admite los segmentos pendientes desde el último punto verificado de la sesión

#### Scenario: Destino ajeno o inconsistente

- **WHEN** el destino pertenece a otra cuenta o un registro de la copia referencia evidencia ausente
- **THEN** se rechaza la restauración y se conserva la versión previa del perfil

### Requirement: Autorización y minimización de datos privados

Cada operación web de acceso a datos privados SHALL verificar la identidad y pertenencia del perfil antes de recuperar o mutar datos. Los errores y registros operativos SHALL excluir credenciales y contenido privado.

#### Scenario: Perfil ajeno en una operación autenticada

- **WHEN** una persona autenticada solicita contenido privado, una mutación o una exportación con el identificador de un perfil ajeno
- **THEN** el sistema rechaza la operación sin recuperar ni revelar el contenido privado, incluso si un identificador de recurso coincide con el de un perfil propio

#### Scenario: Rechazo de un proveedor externo

- **WHEN** un proveedor rechaza una solicitud y su respuesta contiene información de autenticación
- **THEN** la aplicación devuelve un error acotado sin copiar la información de autenticación al cliente ni a registros operativos

### Requirement: Continuidad de acuerdos y prácticas personales

La aplicación SHALL preservar por perfil la definición versionada de cada acuerdo, sus ejercicios, registros, decisiones y referencias al recargar, exportar y restaurar. SHALL mantener legibles los seguimientos históricos con sus reglas originales y validar las nuevas definiciones antes de publicarlas.

#### Scenario: Recuperación de un seguimiento anterior

- **WHEN** se abre una copia compatible con una evaluación histórica de supervivencia y notas de aplicación afirmativa, negativa y ausente
- **THEN** se conservan el umbral original, bloques, revisiones y estados sin inferir si existió una ocasión ni imponer esa medida a nuevos objetivos

#### Scenario: Restaurar acuerdos y cambios

- **WHEN** un perfil con un ejercicio ajustado, otro cerrado y registros por partida se exporta y restaura en una instalación compatible
- **THEN** conserva versiones, lecturas, motivos de cierre, asociaciones y estado activo, incluso si otro perfil contiene identificadores coincidentes

#### Scenario: Acuerdo inválido

- **WHEN** una copia incluye una versión desconocida, una referencia de otro perfil o una regla no admitida
- **THEN** se explica la incompatibilidad antes de sustituir datos y el perfil conserva su estado anterior
