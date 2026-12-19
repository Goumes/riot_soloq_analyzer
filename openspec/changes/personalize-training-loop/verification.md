# Verificación del entrenamiento personal

## Acuerdo y composición de medidas

El responsable confirmó el diseño el 19 de diciembre de 2026. La [PR 62](https://github.com/Goumes/riot_soloq_analyzer/pull/62) parte de `55bd0ae`. En Linux x64 con Node 22.23.4, el código de `a997d126e0b01376579002cb9485383ee45a97e3` pasó typecheck, lint, 295 pruebas web, formato y validación estricta de OpenSpec (19 vigentes y 30 archivados). En la revisión independiente se corrigieron la pérdida de criterios compuestos en la revisión, el falso cero al faltar atribución de equipo y errores de tipos.

[Pruebas reproducibles](../../../web/tests/training-outcomes.test.ts) desde web con `node --experimental-transform-types --test --experimental-test-isolation=none tests/training-outcomes.test.ts`. Un historial admite dos acuerdos sin transferir el protocolo v1. El oro a diez minutos da 1/2 y excluye una muestra de tres por tolerancia. Las capturas dan 1/2 con dos bajas previas a la primera. Ninguna ocasión, la ausencia de cobertura y un cero observado producen lecturas distintas. Las medidas son descriptivas.

La [primera ejecución web](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50518060705/job/155877030296) encontró una suposición de orden en la prueba de restauración del Coach. Dos respuestas pueden coincidir en milisegundo y ordenarse por UUID. La prueba identifica ahora la respuesta antigua por su ID y comprueba su presencia, la ausencia de inventario y la referencia restaurada.

Quedan por verificar la integración de la PR en develop, las lecturas compartidas, la restauración de acuerdos completos y el recorrido de producto. Las tareas siguen abiertas hasta verificar el SHA integrado.
