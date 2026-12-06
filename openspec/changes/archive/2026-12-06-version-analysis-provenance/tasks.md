## 1. Derivación

- [x] 1.1 Definir versiones y dependencias de una métrica de marcador y otra de cronología. Ejecutar fixtures de cambio en fuente/definición, ausencia y lectura con versión anterior. Verificar que la instantánea del Coach conserva sus valores y referencias.

## 2. Operación

- [x] 2.1 Demostrar reutilización con la misma entrada y recomputación solo de afectados. Probar contadores sin PUUID, ID de partida, credenciales ni datos de perfil y registrar cómo reconciliar fallos. Acordar qué versiones se exportan con el responsable de las copias antes de versionar el esquema de intercambio.


## Evidencia

- En `db075b47e8477780ac39e75161dfcd486de84104`, WSL2 x64 6.18.58.1 y Node 22.23.4, las 249 pruebas web y las cinco del repositorio pasaron. El caso de procedencia cambia la hora de una muerte de 990 s a 830 s. La referencia de CS/min queda vigente y la de cronología conserva la muerte anterior con vigencia cambiada. Una versión anterior de la definición queda obsoleta. La copia v3 restaura la instantánea y sus referencias. La lectura de datos sin versión declara normalización desconocida.
- La revisión independiente detectó que un cambio de cohorte podía conservar una referencia vigente y que retener una cronología podía perder su versión. Las regresiones comprueban que un cambio de parche invalida la comparación, que la clave numérica de CS/min permanece, y que una cronología retenida conserva su clave.
- La build compilada con SQLite devolvió ocho contadores enteros en `GET /api/settings/analysis-provenance`. Exigió sesión válida y rechazó un origen ajeno. El proceso cuenta consultas, reutilizaciones, cálculos, datos medidos o ausentes, fallos, reintentos y referencias detectadas como obsoletas. Un cálculo fallido queda fuera de la caché y el siguiente intento para la misma entrada se cuenta como reintento. Los contadores se reinician con el servicio.
- Pasaron los presupuestos de analítica y almacenamiento con 20 y 200 partidas sintéticas, tres calentamientos y 21 repeticiones por caso. El informe conserva las huellas y el entorno. [Muestras y huellas](evidence/bench-wsl2.json).
