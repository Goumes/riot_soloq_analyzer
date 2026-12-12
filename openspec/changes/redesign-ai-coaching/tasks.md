## 1. Operaciones de entrenamiento

- [ ] 1.1 Implantar confirmación vinculada al perfil y a la versión de la propuesta, en la aplicación de propuestas y en cada herramienta de escritura, incluidos los guardados directos del plan. Probar rechazo, reintento, cambio de perfil y versión obsoleta.
- [x] 1.2 Hacer consistente el guardado de objetivos, revisiones y títulos cuando se soliciten conjuntamente. Agregar pruebas que comprueben el estado exacto después de rechazos y carreras.
- **Evidencia de 1.2.** En WSL2 x64 y Node 22.23.4 pasaron 257 pruebas web, typecheck y lint. El batch valida contexto, historial de revisiones, turno y revisión del título antes de publicar. Las pruebas conservan estado ante título o reemplazo inválido, edición manual concurrente, fin de turno y un fallo inyectado después de escribir título, propuestas y partes D1 de la revisión. Un plan equivalente puede guardar su título sin crear otra revisión.

## 2. Evaluación

- [x] 2.1 Preparar fixtures versionados, copias v3 reproducibles y una rúbrica de utilidad y validez. Comprobar de forma determinista el contexto disponible y las referencias de los casos.
- [ ] 2.2 Ejecutar el corpus con el Coach del candidato y registrar los juicios de procedencia, cobertura, incertidumbre y ausencia de atribuciones causales sin diseño para sostenerlas. Exigir cero errores críticos de procedencia, cobertura inventada o causalidad en los casos de aceptación.

- **Evidencia de 2.1.** La [rúbrica v1](evidence/coach-rubric-v1.md) cubre perfiles vacíos, cronología ausente, cambio de cohorte, declaración del jugador y referencia desconocida. Cinco copias sintéticas pasaron la importación v3. La suite de contexto cubrió la comparación de 20 observaciones por bloque, la diferencia descriptiva de 1,5 CS/min, la advertencia por campeón y parche y los casos de procedencia. La valoración de las respuestas del candidato permanece en 2.2.
