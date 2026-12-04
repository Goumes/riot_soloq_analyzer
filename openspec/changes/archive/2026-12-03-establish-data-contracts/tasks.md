## 1. Límites y definiciones

- [x] 1.1 Inventariar las fronteras HTTP, copia, almacén, motor y puente en `docs/contracts/README.md`.
- [x] 1.2 Derivar y verificar el JSON Schema del callback local del Coach. Comprobar la construcción del mensaje Python y el handler real TypeScript con el fixture compartido.

## 2. Compatibilidad

- [x] 2.1 Probar copia v3, migración SQL con sus objetos de origen y rechazo temprano de entradas incompatibles. Incorporar las pruebas a las suites que ejecuta CI.

Pasaron 24 pruebas enfocadas de TypeScript y las 3 pruebas puente del fixture Python. La revisión independiente comprobó autenticación, turno obsoleto y compatibilidad sin `run_id`. La representación JSON `1.0` se probó en los dos runtimes después de corregir el rechazo de Python.

`web/tests/data-migration-contract.test.ts` aplica los SQL reales de 0003 a 0004 con los objetos originales. `docs/contracts/analysis-domain-v3.md` documenta la dependencia de R2 y el flujo de copia v3 hacia D1. La suite Python completa encontró cuatro pruebas HTTP bloqueadas por permisos de sockets locales.
