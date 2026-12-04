## 1. Contrato verificable

- [x] 1.1 Incorporar el fixture sintético compartido y comprobar las solicitudes compatibles e incompatibles con el validador real del puente y el manejador TypeScript.
- [x] 1.2 Ejecutar las dos pruebas, typecheck y lint de TypeScript, y validar el cambio en modo estricto.

Los doce casos pasaron en Python y TypeScript. Pasaron también `npm run typecheck`, el lint de la prueba TypeScript y `openspec validate verify-coach-tool-contract --type change --strict --no-interactive`.
