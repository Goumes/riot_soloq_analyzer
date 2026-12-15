## 1. Operaciones de entrenamiento

- [x] 1.1 Implantar confirmación vinculada al perfil y a la versión de la propuesta, en la aplicación de propuestas y en cada herramienta de escritura, incluidos los guardados directos del plan. Probar rechazo, reintento, cambio de perfil y versión obsoleta.
- [x] 1.2 Hacer consistente el guardado de objetivos, revisiones y títulos cuando se soliciten conjuntamente. Agregar pruebas que comprueben el estado exacto después de rechazos y carreras.
- **Evidencia de 1.1.** El SHA `b9253f596fd6ac71902a15a0509fbd3dd63da565` pasó revisión independiente, typecheck, lint, 263 pruebas web, 5 del repositorio, 61 de Python y 30 de Playwright en WSL2 x64 con Node 22.23.4, Python 3.12.11 y Chromium. Se verificaron rechazo, reintento, perfil distinto aun con IDs coincidentes, versión de propuesta y fuentes obsoletas, planes duplicados, seguimiento tras completar el turno y edición concurrente de perfil. El navegador comprobó que la confirmación publica el plan y lo muestra en Plan y Evolución.
- **Evidencia de 1.2.** En WSL2 x64 y Node 22.23.4 pasaron 257 pruebas web, typecheck y lint para `62d610b`, integrado en `e7d72a3`. El batch valida contexto, historial de revisiones, turno y revisión del título antes de publicar. Las pruebas conservan estado ante título o reemplazo inválido, edición manual concurrente, fin de turno y un fallo inyectado después de escribir título, propuestas y partes D1 de la revisión. Un plan equivalente puede guardar su título sin crear otra revisión. [PR #30](https://github.com/Goumes/riot_soloq_analyzer/pull/30).

## 2. Evaluación

- [x] 2.1 Preparar fixtures versionados, copias v3 reproducibles y una rúbrica de utilidad y validez. Comprobar de forma determinista el contexto disponible y las referencias de los casos.
- [x] 2.2 Ejecutar el corpus con el Coach del candidato y registrar los juicios de procedencia, cobertura, incertidumbre y ausencia de atribuciones causales sin diseño para sostenerlas. Exigir cero errores críticos de procedencia, cobertura inventada o causalidad en los casos de aceptación.

- **Evidencia de 2.1.** La [rúbrica v1](evidence/coach-rubric-v1.md) cubre perfiles vacíos, cronología ausente, cambio de cohorte, declaración del jugador y referencia desconocida. Cinco copias sintéticas pasaron la importación v3. La suite de contexto cubrió la comparación de 20 observaciones por bloque, la diferencia descriptiva de 1,5 CS/min, la advertencia por campeón y parche y los casos de procedencia.
- **Evidencia de 2.2.** Cinco turnos reales del candidato `b9253f5` con `gpt-6.3-astra` y esfuerzo `low` en WSL2 x64. Cero errores críticos y trece referencias verificadas. Se conservan respuestas, puntuaciones, versiones y huellas en la [evaluación v1](evidence/coach-corpus-v1.md).
