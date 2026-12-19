# Verificación del entrenamiento personal

## Acuerdo y composición de medidas

El responsable confirmó el diseño el 19 de diciembre de 2026. La [PR 62](https://github.com/Goumes/riot_soloq_analyzer/pull/62) parte de `55bd0ae`. En Linux x64 con Node 22.23.4, el código de `a997d126e0b01376579002cb9485383ee45a97e3` pasó typecheck, lint, 295 pruebas web, formato y validación estricta de OpenSpec (19 vigentes y 30 archivados). En la revisión independiente se corrigieron la pérdida de criterios compuestos en la revisión, el falso cero al faltar atribución de equipo y errores de tipos.

[Pruebas reproducibles](../../../web/tests/training-outcomes.test.ts) desde web con `node --experimental-transform-types --test --experimental-test-isolation=none tests/training-outcomes.test.ts`. Un historial admite dos acuerdos sin transferir el protocolo v1. El oro a diez minutos da 1/2 y excluye una muestra de tres por tolerancia. Las capturas dan 1/2 con dos bajas previas a la primera. Ninguna ocasión, la ausencia de cobertura y un cero observado producen lecturas distintas. Las medidas son descriptivas.

La [primera ejecución web](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50518060705/job/155877030296) encontró una suposición de orden en la prueba de restauración del Coach. Dos respuestas pueden coincidir en milisegundo y ordenarse por UUID. La prueba identifica ahora la respuesta antigua por su ID y comprueba su presencia, la ausencia de inventario y la referencia restaurada.

La corrección de la prueba pasó cinco veces seguidas en Linux x64. Los controles [web](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50518529639) y [OpenSpec](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50518529705) pasaron sobre `078fbcf37552d7c21142bfc0d78bca25ab2efe36`. Tras el merge, `develop` en `569f19b96927ebd75cbc343a588c1c9a55ef72f0` tiene el mismo árbol. Sobre una extracción limpia de ese SHA pasaron 33 pruebas de training-outcomes, training-outcome-storage y coach-context con Node 22.23.4 en Linux x64. Quedan acreditadas 1.1 y 1.2.

## Lectura compartida

La [PR 63](https://github.com/Goumes/riot_soloq_analyzer/pull/63) pasó typecheck, lint y 300 pruebas en Linux x64 con Node 22.23.4. Pasaron [web](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50519694843) y [OpenSpec](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50519694863) en `8abaae55f99421a7d4860d9ef0329c0ccdfefc50`. En el árbol integrado `d9d47e4f0d8fd50822db75072bcdb4134d46d86b` pasaron las 38 pruebas de training-outcome*, coach-context. La revisión independiente permitió corregir conteos parciales, referencias truncadas, filtros y lecturas históricas. Queda acreditada 1.3.

## Registros del perfil

La [PR 64](https://github.com/Goumes/riot_soloq_analyzer/pull/64) pasó typecheck, lint, 302 pruebas web, quality, spec:check y los controles [web](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50539976271) y [OpenSpec](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50539976254) en `6f00adc0b65fed652b4febfb5a9270576b29f666`. En el árbol integrado `992b45b897203a6665654c1955abeebcb085039f` volvieron a pasar las dos pruebas de personal-records con SQLite, Linux x64 y Node 22.23.4. Las copias segmentadas usan un almacenamiento temporal simulado. La revisión independiente detectó referencias fuera de periodo y modificaciones concurrentes. El cierre ahora verifica la revisión de las fuentes al escribir. Queda acreditada 1.4.
