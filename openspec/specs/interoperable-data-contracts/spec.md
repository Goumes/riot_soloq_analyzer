# interoperable-data-contracts Specification

## Purpose

Mantener interoperables las fronteras entre clientes, rutas HTTP, almacenamiento, motor analítico y puente del coach cuando cambian por separado.

La actualización 0003→0004 y la restauración hacia D1 describen la compatibilidad del Worker. La ruta de recuperación del futuro almacén local se verifica al integrar el instalador Windows.

## Requirements

### Requirement: Contratos verificables entre productores y consumidores

El callback HTTP local de herramientas del Coach SHALL publicar un JSON Schema derivado del validador del servidor. Python y TypeScript SHALL usar la misma forma para transmitir el identificador de conversación, el identificador de turno cuando esté presente, el nombre de herramienta y sus argumentos.

#### Scenario: Fixture compartido del puente

- **WHEN** el puente Python construye el callback para una herramienta admitida y se usa la misma muestra para comprobar el servidor TypeScript
- **THEN** la solicitud coincide con el contrato derivado y el handler acepta los argumentos compatibles y rechaza los incompatibles

#### Scenario: Representación decimal de un valor entero

- **WHEN** la consulta de ejemplos codifica un límite válido como el número JSON `1.0`
- **THEN** el puente y el servidor lo aceptan como un entero dentro del rango

### Requirement: Compatibilidad comprobable del dato persistido

La actualización SQL SHALL conservar identidades, rango y referencias a los objetos del almacén de origen. La restauración v3 SHALL permitir materializar esos datos en un D1 nuevo con los detalles disponibles en la copia.

#### Scenario: Actualización de una base compatible

- **WHEN** se actualiza una base SQL 0003 que contiene partidas, rango y referencias de evidencia y se conservan los objetos del almacén de origen
- **THEN** las identidades y relaciones se pueden comprobar con los mismos valores y claves

#### Scenario: Restauración en el almacén nuevo

- **WHEN** se importa la copia v3 compatible de una cuenta en un perfil del almacén D1 nuevo
- **THEN** el perfil puede recuperar el detalle y las referencias que incluye la copia
