# Secuencia de reescritura

La secuencia deriva de la [visión estratégica original](product/vision.md) y de la [auditoría inicial](audit/). OpenSpec conserva el comportamiento verificable de los cambios activos y archivados. Consulta `npm run spec -- list` para el estado actual.

## Fases y puertas de salida

| Fase de la visión | Entrega y dependencias |
|---|---|
| 1 · Descubrimiento | Reutilizar la auditoría y el benchmark archivados. Contrastar referencias de producto y escalar la carga sintética de 100 a 100.000 partidas antes de atribuir un cuello de botella a producción. |
| 2 · Diseño | Cerrar las fronteras de datos y comparar backend Rust, híbrido Rust/Python y stack actual con núcleo Rust opcional. Decidir mediante ADR con paridad funcional, coste de integración, portabilidad, operación y resultados medidos. |
| 3 · Fundamentos | Preservar datos e identidades con restauración, migraciones y pipeline verificables antes de ampliar fuentes. |
| 4 · Motor | Ampliar métricas personales verificadas y análisis temporal, espacial y contextual. Incorporar incertidumbre y benchmarking una vez que haya cohortes comparables y una fuente permitida. |
| 5 · Coaching | Enlazar afirmaciones con partidas, métricas, muestra e incertidumbre. Evaluar ejercicios y recomendaciones longitudinales con un contrato independiente del proveedor. |
| 6 · Experiencia | Revisar rango y LP, el dashboard, la navegación y la accesibilidad de móvil a ultrawide. Evaluar web/PWA, Electron, Tauri e híbrido antes de decidir escritorio. |
| 7 · Integración | Probar migraciones, compatibilidad de histórico, contratos, flujos de navegador y CI sobre una referencia recuperable. |
| 8 · Optimización | Medir antes y después con la misma carga. Priorizar rendimiento que afecte al jugador y revisar seguridad, licencias y coste de operación. |
| 9 · Validación | Contrastar arquitectura, estadística, UX, seguridad y rendimiento mediante revisión independiente. Cerrar solo con los criterios de éxito verificados o un bloqueo documentado. |

## Cambios y dependencias

| Cambio | Depende de | Entrega que permite integrarlo |
|---|---|---|
| `bootstrap-spec-driven-development` | — | Instalación, validación, coordinación y continuidad verificadas. |
| `audit-existing-architecture` | Bootstrap | Evidencia y capacidades iniciales revisadas. |
| `align-checkpoint-metric-validity` | Bootstrap y auditoría | Evolución y coach admiten las mismas muestras de oro, CS y XP a 10/14 min. |
| `define-domain-model` | Auditoría | Identidad, unidades y ausencia de evidencia definidas mediante fixtures. |
| `verify-coach-tool-contract` | Modelo de dominio | Primer fixture de contrato compartido entre el puente Python y el servidor TypeScript. |
| `establish-data-contracts` | Modelo de dominio, contrato inicial del coach y restauración | JSON Schema del callback, compatibilidad de la copia v3 y prueba de actualización SQL. |
| `repair-backup-roundtrip` | Auditoría | Copia y restauración probadas en los límites soportados. |
| `benchmark-analytics-engine` | Auditoría y métricas temporales | Línea base reproducible de TypeScript. |
| `evaluate-rust-architecture` | Benchmark y contratos | ADR de viabilidad basado en paridad, latencia, memoria y coste de integración. |
| `migrate-analytics-engine` | ADR favorable, contratos y métricas temporales | Primer agregado con paridad y retorno al motor actual. |
| `redesign-data-pipeline` | Contratos y restauración | Reintentos, concurrencia y publicación coherente bajo fallos. |
| `implement-statistical-validation` | Modelo y métricas temporales | Primera comparación con cobertura e incertidumbre explícitas. |
| `implement-player-benchmarking` | Validación estadística y pipeline | Primera métrica en cohortes comparables con procedencia. |
| `redesign-ranked-progression` | Modelo de dominio | Trayectoria con resolución, cobertura y procedencia por cola. |
| `implement-evidence-traceability` | Contratos | Identificadores resolubles y cobertura recuperable por afirmación. |
| `redesign-ai-coaching` | Trazabilidad y validación estadística | Primer flujo de recomendaciones y evaluación de su evidencia. |
| `redesign-frontend` | Modelo de dominio | Primera mejora de interpretación y accesibilidad validada en navegador. |
| `harden-security` | Contratos | Verificación de límites de confianza y protección de datos. |
| `evaluate-tauri-desktop` | Endurecimiento de seguridad | ADR de viabilidad para un eventual cliente de escritorio. |
| `optimize-performance` | Benchmark y pipeline | Un cuello de botella medido, corregido y vuelto a medir. |

Tras la auditoría, la corrección temporal, el modelo de dominio y la restauración tienen ámbitos separados. Tras acordar contratos, la trazabilidad y la evaluación de Rust pueden avanzar en paralelo con datos y seguridad. Cuando coincidan sobre un esquema o migración, el coordinador integra primero al propietario de ese contrato y actualiza la base de los demás.

La migración a Rust requiere un ADR favorable y evidencia de paridad. La evaluación incluye límites del Worker y del escritorio, coste de serialización y despliegue. Los experimentos usan fixtures locales. El benchmarking de otros jugadores y la integración con el cliente requieren fuente, permisos y condiciones de uso verificados.

El ADR de evaluación mantiene el motor TypeScript y difiere `migrate-analytics-engine` hasta medir una mejora en un recorrido representativo. `redesign-data-pipeline` puede avanzar con los contratos y la restauración ya verificados. [Decisión y condiciones de adopción](adr/0002-evaluar-nucleo-analitico-rust.md).

Los cambios futuros se activan al resolver su decisión de entrada. La escala de copias por encima del límite de un archivo se decidirá cuando la restauración acotada aporte un protocolo y medidas reproducibles.

## Referencias de producto

| Referencia | Criterio para SoloQ Lab |
|---|---|
| DPM.LOL | Conectar filtros, historial y LP. Una comparación debe explicar el recorte de cola, rol, parche o fase y permitir abrir sus partidas. [Data Studio](https://dpm.lol/studio/clear/platform?lane=bottom) · [Seguimiento de LP](https://dpm.lol/premium) |
| iTeroCoach | Vincular el análisis pospartida con una prioridad de entrenamiento y dejar el detalle accesible. [Macro Coach](https://www.itero.gg/) · [Simplificación de la interfaz](https://www.itero.gg/articles/app-update-v3-10) |
| Mobalytics | Facilitar la comparación consigo mismo y entre cohortes comparables, con unidades y muestra visibles. [Guía de GPI](https://mobalytics.gg/lol/guides/mobalytics-beginners-guide#h-gamer-performance-index-gpi) |
| League of Graphs | Mantener filtros de campeón, rol y rango fáciles de encontrar en vistas densas. [Estadísticas y filtros](https://www.leagueofgraphs.com/) |

El benchmarking de práctica usa cohortes explicables y respeta el rango oficial de Riot. La evaluación de escritorio requiere verificar qué datos permite usar Riot y en qué momento. [Políticas de League of Legends](https://developer.riotgames.com/docs/lol).
