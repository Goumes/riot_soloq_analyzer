## 1. Preparación

- [x] 1.1 Fijar la versión de OpenSpec y verificar la instalación oficial para Codex en una copia limpia.
- [x] 1.2 Integrar la preparación en el devcontainer y validar una especificación incorrecta y un archivo incompleto con los comandos usados en CI.

## 2. Operación

- [x] 2.1 Enlazar la auditoría, las capacidades iniciales y los cambios independientes desde AGENTS.md.
- [x] 2.2 Validar las skills propias y documentar coordinación, contratos, revisión, reanudación y medición.

`npm ci`, `npm run spec:setup` y `openspec update` reprodujeron la instalación en una copia temporal. La CLI instaló siete skills oficiales para Codex y se copiaron dos skills del repositorio. El validador de Agent Skills aprobó ambas. La validación estricta rechazó un requisito sintético sin escenarios y el control de archivo rechazó una tarea pendiente.
