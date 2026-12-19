## ADDED Requirements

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
