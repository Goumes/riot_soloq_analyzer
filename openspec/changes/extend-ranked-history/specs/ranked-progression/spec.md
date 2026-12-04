## ADDED Requirements

### Requirement: Calendario de temporadas y tendencias competitivas

La trayectoria SHALL mostrar temporadas según un calendario versionado con procedencia y cobertura por plataforma. SHALL mostrar winrate y rachas observadas para la misma cola, periodo y filtros declarados, incluyendo número de partidas elegibles y exclusiones.

#### Scenario: Periodo con hueco y remake

- **WHEN** el periodo contiene un remake, una zona sin cobertura y partidas de dos colas
- **THEN** la tendencia separa colas, excluye el remake y marca el hueco sin atribuir variaciones de LP a partidas individuales
