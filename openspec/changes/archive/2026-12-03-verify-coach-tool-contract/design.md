## Context

El esquema de la herramienta en `coach_bridge/tools.py` define los argumentos que el puente ofrece al proveedor. El servidor TypeScript verifica esos argumentos al recibir la llamada de la herramienta.

## Decisions

- Usar el esquema anunciado por Python como definición de la solicitud. Cada caso del fixture compartido indica los argumentos y el resultado observable. Un número expresa cuántos ejemplos se esperan con cinco partidas disponibles y `null` representa un rechazo.
- Ejecutar la validación real de Python y el manejador TypeScript con SQLite temporal. Comprobar el valor por defecto y los dos límites con recuentos de partidas, además de la aceptación de todos los patrones.
- Mantener la prueba acotada a los argumentos de esta herramienta que cruzan el puente. Los enteros positivos del fixture se escriben como enteros JSON, tal como los serializa el puente tras validarlos.

## Risks / Trade-offs

El fixture detecta cambios en las entradas cubiertas. Un cambio intencionado del contrato exige revisar y actualizar los casos para los dos consumidores.
