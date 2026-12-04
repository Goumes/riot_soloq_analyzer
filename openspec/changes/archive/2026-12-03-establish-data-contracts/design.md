## Context

Las rutas web validan datos en ejecución, D1 usa migraciones SQL y el puente Python comparte protocolo con TypeScript. Las copias v3 y la evidencia del coach cruzan fronteras de versión y ejecución.

## Goals

Comprobar el primer intercambio HTTP del Coach con un origen canónico y fixtures compartidos. Verificar los formatos persistentes compatibles.

## Decisions

- Inventariar por frontera propietario de la definición, modos de compatibilidad y mecanismo de validación. Derivar JSON Schema del Zod que ejecuta el callback de herramientas. Mantener migraciones SQL como historial autoritativo de datos guardados.
- Reutilizar fixtures del puente y la validación TypeScript/Python para probar paridad. Incorporar cobertura de copias v3, contexto que contiene referencias a evidencia y migración desde una revisión anterior de D1.
- Comprobar el artefacto con la suite web de CI y la construcción de solicitudes reales con la suite Python. Añadir la prueba de migración usando los SQL existentes y un fixture sintético con sus objetos originales.

## Risks / Trade-offs

Una generación que omita un refinamiento semántico puede aceptar un documento ilegible. Conservar pruebas de esos refinamientos en el validador autoritativo e incluir errores de versión y de unidades en los fixtures.
