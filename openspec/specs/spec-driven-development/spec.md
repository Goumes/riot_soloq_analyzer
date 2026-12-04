# spec-driven-development Specification

## Purpose

Mantener un flujo reproducible para planificar, verificar, integrar y reanudar cambios del producto con OpenSpec y Codex.

## Requirements

### Requirement: Instalación reproducible

El repositorio SHALL fijar la CLI oficial OpenSpec y ofrecer la instalación local de sus skills para Codex.

#### Scenario: Preparación de una copia limpia

- **WHEN** se instalan las dependencias con el lockfile y se ejecuta la preparación de OpenSpec
- **THEN** la CLI informa la versión fijada y Codex dispone del router y las skills del perfil elegido

### Requirement: Verificación antes del archivo

El flujo SHALL comprobar la estructura de las especificaciones, los cambios y las tareas archivadas. Cada cambio de comportamiento SHALL aportar las pruebas funcionales correspondientes.

#### Scenario: Detección de un cambio archivado con tareas abiertas

- **WHEN** la validación del repositorio encuentra un cambio archivado con alguna tarea pendiente
- **THEN** la comprobación de OpenSpec falla

#### Scenario: Detección de una especificación inválida

- **WHEN** se valida una especificación con un requisito sin escenarios
- **THEN** la comprobación de estructura falla

### Requirement: Continuidad y coordinación

El repositorio SHALL permitir localizar las capacidades afectadas, dependencias, tareas y decisiones de cada cambio sin recurrir a conversaciones anteriores.

#### Scenario: Selección de la siguiente tarea

- **WHEN** un agente empieza una sesión desde una copia del repositorio
- **THEN** puede localizar desde AGENTS.md las especificaciones, los cambios activos, sus tareas y las dependencias que condicionan la próxima tarea
