# Tasks

## 1. Elegibilidad de indicadores

- [x] 1.1 Agregar una regresión con una muestra desplazada a 16 segundos y demostrar que el agregado anterior la cuenta mientras Evolución la deja ausente.
- [x] 1.2 Leer los indicadores de punto temporal desde el catálogo al agregar. Verificar con pruebas el límite inclusivo de 15 segundos, el cero observado, una diferencia negativa, un resumen sin muestra y una cronología inválida.

## 2. Integración

- [x] 2.1 Verificar mediante una comparación de cohortes del Coach que una muestra ausente mantiene la diferencia sin calcular cuando falta la observación de uno de los extremos. Ejecutar `npm --prefix web test` y `npm --prefix web run typecheck`.
- [x] 2.2 Validar el cambio con OpenSpec en modo estricto y revisar el diff junto a los escenarios de aceptación.

## Workflow follow-up

- Archivar después de verificar los escenarios y completar la revisión, y validar la especificación consolidada.
