# analysis-domain-model Specification

## Purpose

Fijar la semántica de identidad y medición para intercambiar evidencia de entrenamiento entre formatos sin perder su significado histórico.

## Requirements

### Requirement: Identidad canónica y procedencia

El modelo SHALL representar cuenta, perfil, partida, participante, evento y observación con alcance y procedencia explícitos, y preservar las referencias válidas al adaptar formatos compatibles.

#### Scenario: Cambio confirmado de PUUID

- **WHEN** se adapta un historial con un PUUID anterior vinculado mediante evidencia del mismo participante
- **THEN** el perfil conserva el vínculo con sus partidas y eventos y se puede identificar de qué dato procede cada identificador

### Requirement: Unidad y disponibilidad de las mediciones

El contrato v3 SHALL expresar fechas de partida en milisegundos de época Unix y los tiempos de duración y cronología en segundos. SHALL preservar la distinción entre mediciones ausentes y ceros observados.

#### Scenario: Cronología de Riot y de una copia v3

- **WHEN** Riot aporta un evento en milisegundos relativos y se vuelve a leer ese evento desde una copia v3 con el tiempo en segundos
- **THEN** la partida conserva su fecha absoluta, el evento conserva el mismo tiempo relativo y su identificador sigue referenciando la misma evidencia

#### Scenario: Partida con marcador y sin cronología

- **WHEN** una copia compatible incluye una partida con cero muertes y cronología ausente
- **THEN** el cero se conserva en el marcador y los datos derivados de la cronología siguen ausentes

### Requirement: Plataforma de partida y alcance de cola

El historial SHALL vincular los identificadores de partida a la plataforma del perfil y distinguir Solo/Duo de otras colas y de las copias antiguas con cola desconocida.

#### Scenario: Copia compatible sin cola y partida de otra plataforma

- **WHEN** se importa un historial v3 de la plataforma del perfil sin datos de cola y se intenta importar otro con un identificador de otra plataforma
- **THEN** se conserva el historial válido con cola desconocida y se rechaza el identificador de la otra plataforma
