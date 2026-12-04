# statistical-validation Specification

## Purpose

Comunicar la incertidumbre de las comparaciones de Evolución cuando las sesiones observadas permiten una estimación con supuestos explícitos.

## Requirements

### Requirement: Elegibilidad de las comparaciones por sesiones

Evolución SHALL ofrecer una estimación complementaria de Súbditos por minuto en modo Mediana. Requiere dos bloques disjuntos de 20 partidas con el dato de la cuenta activa, cola Solo/Dúo confirmada y el mismo rol, campeón y parche conocidos. Las partidas con menos de cuatro horas entre inicios consecutivos SHALL contar como una sesión observada. Cada bloque SHALL tener al menos ocho sesiones observadas y ambos bloques SHALL quedar separados por al menos cuatro horas entre inicios.

#### Scenario: Cobertura, composición o separación insuficientes

- **WHEN** falta un dato de CS/min, cambia la composición, ambos bloques comparten una sesión o faltan sesiones
- **THEN** la lectura adicional indica la restricción y omite la estimación inferencial
- **AND** la comparación descriptiva sigue sus reglas de cobertura

### Requirement: Incertidumbre de las comparaciones de ventanas

El resultado SHALL incluir la diferencia reciente menos anterior entre las medianas de los valores por sesión, su intervalo binomial conservador al 95 % bajo los supuestos documentados y el número de sesiones de cada bloque. Cada valor por sesión SHALL ser la mediana de CS/min de sus partidas visibles. Evolución SHALL comunicar las limitaciones observacionales y de dependencia. El Coach SHALL recibir el mismo resultado o motivo de insuficiencia al adjuntar la comparación.

#### Scenario: Bloques comparables con dispersión

- **WHEN** ambos bloques cumplen los requisitos y el intervalo tiene amplitud
- **THEN** Evolución muestra la estimación, sus límites condicionales y los tamaños efectivos
- **AND** la comparación adjunta al Coach contiene la misma estimación, límites y tamaños

#### Scenario: Dispersión insuficiente

- **WHEN** el intervalo calculado carece de amplitud
- **THEN** el resultado indica la restricción y omite la estimación inferencial

#### Scenario: Cero observado y otras lecturas

- **WHEN** una partida elegible registra cero CS/min
- **THEN** su valor participa en la mediana de la sesión
- **AND** otros indicadores o la agregación Media mantienen su lectura descriptiva
