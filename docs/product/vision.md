# Reescritura integral de riot_soloq_analyzer — Next Generation

## Orientación desktop-first

SoloQ Lab acompaña las sesiones de League of Legends desde una aplicación rápida y ligera. Windows x64 es el primer destino. La aplicación debe consultar datos ya sincronizados sin conexión y ofrecer revisión pospartida con evidencia. La web sigue como interfaz complementaria cuando el coste lo permita. Ambas comparten dominio TypeScript, contratos y componentes donde el recorrido lo permita.

Se mantienen los objetivos analíticos, de coaching y de evaluación de esta visión. El [roadmap](../rewrite-roadmap.md#etapa-desktop-first) ordena el desarrollo, automatización, distribución y conservación. El primer punto de control es una demostración aislada de rango y LP. Se requiere validación antes de migrar el resto.

## 1. Objetivo principal

Quiero que realices una auditoría, rediseño, reestructuración y reescritura profunda de la aplicación actual.

El objetivo es transformar el proyecto en una plataforma de análisis competitivo y coaching personalizado de League of Legends de alta calidad, comparable en madurez técnica, usabilidad y profundidad analítica con herramientas como DPM.LOL, IteroCoach, Mobalytics, League of Graphs y otras plataformas relevantes.

No quiero una simple refactorización ni una traducción del código existente a otro lenguaje. Quiero reconsiderar la arquitectura, las tecnologías, las funcionalidades y las decisiones de diseño desde sus fundamentos.

El objetivo final del producto es ayudar al jugador a mejorar de manera medible, identificar sus errores recurrentes, comprender sus fortalezas y debilidades y progresar competitivamente hasta alcanzar rangos elevados como Máster o superiores.

## 2. Autonomía y metodología de trabajo

Actúa como un equipo multidisciplinar de ingeniería de software, arquitectura, ciencia de datos, diseño de producto, UX/UI, seguridad y análisis competitivo de League of Legends.

Utiliza tantos agentes y subagentes en paralelo como estén disponibles y resulte conveniente. Delega responsabilidades, coordina sus resultados y realiza revisiones cruzadas independientes.

Distribuye el trabajo, entre otros, en los siguientes ámbitos:

- Auditoría del repositorio y arquitectura actual.
- Investigación tecnológica y selección de stack.
- Ingeniería de datos.
- Desarrollo del motor analítico.
- Estadística y análisis competitivo.
- Backend e infraestructura.
- Frontend y visualización de datos.
- UX/UI y diseño de producto.
- Integración con League of Legends.
- Coaching mediante inteligencia artificial.
- Seguridad y cumplimiento de políticas de Riot.
- Rendimiento y optimización.
- Testing y control de calidad.
- CI/CD y mantenimiento del repositorio.

Evita conflictos entre agentes mediante una división clara de responsabilidades, contratos de interfaces y worktrees de Git cuando sea conveniente.

No te limites a recomendar cambios: implementa las mejoras, verifica su funcionamiento e intégralas en el proyecto.

Tienes autorización para cuestionar, modificar o descartar cualquier requisito técnico de este prompt si encuentras una alternativa objetivamente superior. Documenta las razones y demuestra sus ventajas cuando sea posible.

## 3. Auditoría inicial

Antes de realizar modificaciones importantes:

- Comprende íntegramente el repositorio.
- Identifica la arquitectura, tecnologías y dependencias actuales.
- Analiza todas las funcionalidades existentes.
- Detecta deuda técnica, duplicidades, código obsoleto y errores.
- Identifica problemas de rendimiento mediante profiling.
- Evalúa la calidad y fiabilidad de los datos.
- Analiza los problemas de usabilidad.
- Revisa las integraciones externas.
- Evalúa la cobertura y calidad de los tests.
- Identifica funcionalidades aparentemente correctas que produzcan resultados estadísticos engañosos.
- Revisa el historial de Git y las decisiones arquitectónicas anteriores.
- Establece una línea base de rendimiento, consumo de recursos y comportamiento funcional.

No des por válida ninguna decisión únicamente porque ya esté implementada.

Preserva una referencia recuperable de la versión actual y protege los datos existentes antes de realizar migraciones.

## 4. Rediseño arquitectónico y adopción de Rust

Evalúa seriamente Rust como tecnología central del nuevo motor analítico.

Considera una arquitectura modular e híbrida que permita utilizar la tecnología más adecuada para cada responsabilidad.

Investiga y evalúa:

- Rust como núcleo de procesamiento y análisis.
- Polars para procesamiento columnar y análisis estadístico.
- Rayon para paralelización de cálculos.
- Tokio para concurrencia asíncrona.
- Serde para serialización y validación estructural de datos.
- Axum para el backend HTTP.
- PyO3 y Maturin para interoperabilidad con Python.
- Tauri para una posible aplicación de escritorio.
- Apache Arrow y Parquet para almacenamiento e intercambio de datos.
- DuckDB, SQLite y PostgreSQL según las necesidades reales del producto.
- TypeScript para las interfaces de usuario.
- Python para experimentación estadística, inteligencia artificial y funcionalidades donde siga siendo competitivo.

No es obligatorio utilizar todas estas tecnologías.

Evalúa al menos tres arquitecturas alternativas:

1. Backend predominantemente en Rust.
2. Arquitectura híbrida Rust/Python.
3. Arquitectura optimizada sobre el stack actual con componentes nativos en Rust.

Compara rendimiento, mantenibilidad, complejidad, escalabilidad, experiencia de desarrollo, portabilidad, consumo de recursos y coste operativo.

Implementa pruebas de concepto y benchmarks cuando sean necesarios para tomar decisiones fundamentadas.

Prioriza Rust especialmente en aquellas áreas donde pueda proporcionar ventajas reales:

- Procesamiento masivo de partidas.
- Procesamiento de timelines.
- Agregaciones estadísticas.
- Análisis espacial y temporal.
- Cálculos paralelos.
- Normalización de datos.
- Modelado seguro del dominio.
- Detección de patrones.
- Procesamiento local de grandes conjuntos de datos.

No introduzcas microservicios, dependencias, abstracciones o complejidad arquitectónica innecesaria.

El motor analítico debe poder funcionar de manera independiente del frontend, del proveedor de inteligencia artificial y, en la medida de lo posible, de la infraestructura de almacenamiento.

## 5. Motor de análisis competitivo

Esta debe ser la pieza central del proyecto y su principal elemento diferenciador.

Diseña un motor capaz de transformar datos brutos de League of Legends en información competitiva útil, fiable, contextualizada y accionable.

El motor debe estar preparado para analizar desde unas pocas partidas individuales hasta grandes conjuntos de datos históricos.

Implementa o mejora, según su viabilidad:

### Rendimiento individual

- KDA contextualizado.
- CS por minuto y evolución temporal del farmeo.
- Diferencias de oro, experiencia y súbditos.
- Eficiencia económica.
- Participación en asesinatos.
- Daño infligido y recibido contextualizado.
- Conversión de ventajas individuales.
- Consistencia entre partidas.
- Impacto en diferentes fases del juego.
- Rendimiento según rol y campeón.

### Análisis temporal

- Evolución de la ventaja individual y colectiva.
- Identificación de puntos de inflexión.
- Análisis de eventos relevantes.
- Muertes antes de objetivos importantes.
- Pérdidas de ventaja.
- Ventanas de oportunidad.
- Evolución de oro y experiencia.
- Transiciones entre early, mid y late game.
- Aprovechamiento de ventajas obtenidas en línea.

### Análisis espacial

- Mapas de calor de muertes.
- Posicionamiento en eventos y frames disponibles.
- Zonas de riesgo.
- Distribución espacial de eventos relevantes.
- Patrones asociados a objetivos.
- Análisis del posicionamiento relativo cuando los datos lo permitan.

No inventes posiciones continuas ni reconstrucciones precisas si la granularidad de los datos originales no lo permite.

### Análisis contextual

Ten en cuenta:

- Rol.
- Campeón.
- Matchup.
- Parche.
- Composición de equipo.
- Duración de partida.
- Rango.
- Ventaja o desventaja previa.
- Estado de la partida.
- Tipo de cola.
- Tamaño de muestra.

Evita evaluar situaciones diferentes mediante métricas descontextualizadas.

Una estadística elevada no implica necesariamente un buen rendimiento, del mismo modo que una estadística baja no implica necesariamente una mala decisión.

### Análisis avanzado

Investiga e implementa cuando exista suficiente evidencia:

- Detección de patrones recurrentes.
- Detección de anomalías.
- Tendencias longitudinales.
- Segmentación de partidas.
- Identificación de factores asociados al rendimiento.
- Estimaciones probabilísticas calibradas.
- Comparaciones entre jugadores.
- Benchmarking contra rangos superiores.
- Identificación de habilidades con mayor potencial de mejora.
- Intervalos de confianza.
- Evaluación de la significación práctica de las métricas.
- Detección de mejoras sostenidas frente a variaciones aleatorias.

Distingue explícitamente entre correlación, causalidad, hipótesis e inferencias.

No construyas métricas artificialmente sofisticadas que no proporcionen información útil al jugador.

## 6. Sistema de comparación competitiva

Diseña un sistema que permita comparar el rendimiento del jugador con:

- Su rendimiento histórico.
- Jugadores de su mismo rango.
- Jugadores de rangos superiores.
- Jugadores del mismo campeón y rol.
- Jugadores en condiciones comparables.
- Sus mejores y peores periodos competitivos.

El sistema debe poder responder preguntas como:

- ¿Qué diferencias existen entre mi rendimiento y el de un jugador de Máster?
- ¿Qué errores aparecen con mayor frecuencia en mis derrotas?
- ¿Qué habilidades están mejorando realmente?
- ¿En qué situaciones pierdo ventajas?
- ¿Qué factores están limitando mi progreso?
- ¿Qué debería entrenar prioritariamente?
- ¿Estoy jugando mejor aunque todavía no se refleje en mi rango?

Considera mecanismos de recopilación, almacenamiento y actualización de datasets de referencia que respeten las limitaciones y políticas de Riot Games.

No presupongas que disponer de un gran volumen de partidas garantiza que las comparaciones sean representativas.

## 7. Sistema de progresión competitiva y ELO

Rediseña completamente el seguimiento de la evolución competitiva.

Incluye:

- Historial de rango y LP.
- Gráficos interactivos de progresión.
- Evolución por temporadas y periodos.
- Tendencias de winrate.
- Rachas.
- Rendimiento por campeón.
- Rendimiento por rol.
- Evolución de habilidades individuales.
- Comparación entre bloques de partidas.
- Detección de estancamiento.
- Identificación de periodos de mejora o deterioro.
- Relación entre métricas de rendimiento y evolución competitiva.

Diferencia entre rango visible, LP, MMR real y estimaciones.

No inventes valores históricos de LP ni MMR que Riot no proporcione. Implementa snapshots periódicos y distingue visualmente entre datos observados, reconstruidos y estimados.

El sistema debe permitir comprobar si el jugador está mejorando independientemente de las fluctuaciones a corto plazo de su rango.

## 8. Rediseño del sistema de coaching mediante IA

El coach debe convertirse en una herramienta de mejora a largo plazo, no en un generador de consejos genéricos.

La inteligencia artificial debe recibir datos estructurados, validados, contextualizados y relevantes.

Separa claramente:

- Obtención de datos.
- Validación.
- Cálculo determinista de métricas.
- Interpretación estadística.
- Generación de evidencias.
- Interpretación mediante IA.
- Recomendaciones de entrenamiento.
- Seguimiento de objetivos.

Evita delegar cálculos que puedan realizarse determinísticamente a un modelo de lenguaje.

El coach debe disponer de mecanismos para:

- Analizar partidas individuales.
- Analizar sesiones de juego.
- Analizar bloques de partidas.
- Realizar evaluaciones longitudinales.
- Identificar patrones persistentes.
- Establecer prioridades de mejora.
- Crear objetivos medibles.
- Diseñar ejercicios y planes de entrenamiento.
- Evaluar objetivos anteriores.
- Adaptar recomendaciones al progreso.
- Identificar cuándo una recomendación anterior no está funcionando.
- Distinguir entre problemas puntuales y recurrentes.
- Reducir recomendaciones redundantes.

Implementa trazabilidad entre las afirmaciones del coach y los datos que las respaldan.

Cada afirmación relevante debería poder responder:

- ¿En qué partidas se basa?
- ¿Qué métricas la respaldan?
- ¿Qué tamaño de muestra existe?
- ¿Qué grado de incertidumbre tiene?
- ¿Qué excepciones existen?
- ¿Qué acción concreta puede realizar el jugador?

Evita atribuir intenciones, decisiones tácticas o errores mecánicos que no puedan inferirse razonablemente de los datos disponibles.

El sistema debe ser agnóstico respecto al proveedor y modelo de inteligencia artificial, en la medida de lo razonable.

Optimiza costes, consumo de tokens, contexto, caché y calidad de las respuestas.

## 9. Evaluación de una aplicación de escritorio

Investiga si Tauri es una plataforma adecuada para transformar el producto en una aplicación de escritorio ligera.

Evalúa las ventajas e inconvenientes frente a:

- Aplicación web tradicional.
- PWA.
- Electron.
- Tauri.
- Arquitectura híbrida web/escritorio.

Explora funcionalidades como:

- Detección automática de partidas terminadas.
- Sincronización automática del historial.
- Análisis pospartida.
- Integración permitida con el cliente de League of Legends.
- Almacenamiento y procesamiento local.
- Notificaciones.
- Funcionamiento parcial sin conexión.
- Seguimiento automático de objetivos.
- Sincronización en segundo plano mientras la aplicación esté ejecutándose.
- Gestión de recursos y actualizaciones.

No utilices lectura de memoria del proceso, inyección de código, manipulación del juego, técnicas de evasión ni mecanismos que puedan comprometer la compatibilidad con Vanguard o las políticas de Riot.

Verifica las políticas y documentación vigentes antes de implementar integraciones.

Siempre que sea viable, mantén la compatibilidad con la versión web mediante un frontend compartido.

No conviertas el producto exclusivamente en una aplicación de escritorio sin justificar claramente esa decisión.

## 10. Rediseño completo de frontend y UX/UI

Analiza DPM.LOL, IteroCoach, Mobalytics, League of Graphs y otras herramientas relevantes como referencias de producto.

Investiga sus fortalezas, debilidades, formas de presentar información, visualizaciones y experiencia de usuario.

No copies sus diseños ni utilices recursos propietarios sin autorización.

Diseña una identidad visual propia, profesional, moderna, coherente y centrada en la utilidad.

Prioriza:

- Claridad visual.
- Jerarquía de información.
- Navegación intuitiva.
- Visualizaciones interactivas.
- Rapidez percibida.
- Accesibilidad.
- Diseño responsive completo.
- Compatibilidad con móviles, tablets, monitores convencionales y ultrawide.
- Personalización.
- Estados de carga, error y ausencia de datos.
- Consistencia entre pantallas.

Reconsidera todas las páginas y funcionalidades existentes.

Elimina aquellas que no aporten suficiente valor.

Combina aquellas que sean redundantes.

Introduce nuevas funcionalidades cuando exista una justificación clara.

Diseña diferentes niveles de profundidad:

- Resumen rápido.
- Diagnóstico de rendimiento.
- Exploración avanzada.
- Evidencias detalladas.
- Coaching accionable.

Evita saturar al usuario con métricas que no sepa interpretar.

El dashboard principal debe responder rápidamente a tres preguntas:

1. ¿Cómo estoy jugando?
2. ¿Qué está limitando mi progreso?
3. ¿Qué debería hacer para mejorar?

## 11. Ingeniería de datos y fiabilidad

Diseña un pipeline de datos robusto, incremental, auditable y reproducible.

Incluye:

- Ingesta incremental.
- Deduplicación.
- Validación de esquemas.
- Normalización.
- Versionado de datos.
- Versionado de métricas.
- Gestión de datos incompletos.
- Migraciones.
- Caché.
- Reintentos.
- Rate limiting.
- Procesamiento paralelo controlado.
- Trazabilidad.
- Invalidación de resultados obsoletos.
- Recuperación ante errores.
- Observabilidad.

Utiliza el sistema de tipos de Rust cuando sea apropiado para prevenir errores de dominio.

Distingue explícitamente:

- Datos ausentes frente a valores de cero.
- Segundos frente a milisegundos.
- Diferentes identificadores.
- Roles y posiciones.
- Diferentes versiones del juego.
- Remakes frente a derrotas.
- Partidas incompletas frente a partidas válidas.
- Datos observados frente a inferencias.

Evita recalcular información que no haya cambiado.

No utilices cuentas, jugadores, regiones, identificadores, credenciales ni configuraciones hardcodeadas.

La aplicación debe poder funcionar con diferentes usuarios, cuentas, regiones y roles.

## 12. Rendimiento y escalabilidad

Establece benchmarks reproducibles antes y después de las modificaciones.

Evalúa, cuando sea posible:

- Tiempo de arranque.
- Consumo de RAM.
- Consumo de CPU.
- Tiempo de procesamiento por partida.
- Tiempo de procesamiento de timelines.
- Velocidad de sincronización.
- Tiempo de respuesta de consultas.
- Rendimiento de agregaciones.
- Latencia del frontend.
- Tamaño de almacenamiento.
- Coste computacional del análisis.
- Consumo de tokens.
- Escalabilidad con diferentes tamaños de dataset.

Utiliza escenarios representativos de 100, 1.000, 10.000 y 100.000 partidas, recurriendo a datasets sintéticos claramente identificados cuando no existan datos reales suficientes.

No confundas benchmarks sintéticos con resultados reales de producción.

Identifica cuellos de botella antes de optimizar.

Prioriza las optimizaciones que tengan un impacto real en la experiencia del usuario.

No sacrifiques la corrección estadística por mejorar el rendimiento.

## 13. Seguridad, testing y calidad

Implementa una estrategia de testing integral que incluya:

- Tests unitarios.
- Tests de integración.
- Tests end-to-end.
- Property-based testing cuando sea apropiado.
- Tests de regresión.
- Validación de métricas estadísticas.
- Tests con datos incompletos.
- Tests con casos extremos.
- Tests de migración.
- Tests de rendimiento.
- Tests de concurrencia.
- Tests de accesibilidad y diseño responsive.

Presta especial atención a los errores silenciosos que puedan producir recomendaciones incorrectas.

Protege credenciales, claves de API, información personal y datos de usuarios.

No expongas secretos en el frontend, repositorio, logs ni aplicación de escritorio distribuida.

Mantén el cumplimiento de las políticas de Riot Games y de las licencias de las dependencias.

## 14. GitHub, CI/CD y mantenibilidad

Preserva y mejora el pipeline actual de GitHub.

Mantén o incorpora:

- Integración continua.
- Compilación automatizada.
- Linting.
- Formateo.
- Tests automatizados.
- Auditoría de dependencias.
- Gestión de versiones.
- Migraciones verificables.
- Builds reproducibles.
- Documentación de instalación.
- Documentación de arquitectura.
- Documentación de desarrollo.
- Releases de escritorio si procede.

Realiza commits coherentes, pequeños y trazables.

No destruyas el historial de Git, no realices force pushes ni elimines datos persistentes sin mecanismos seguros de recuperación.

Documenta las decisiones arquitectónicas importantes mediante ADRs.

El proyecto debe poder ser mantenido y ampliado posteriormente tanto por desarrolladores humanos como por agentes de programación.

## 15. Plan de ejecución

Organiza el trabajo en fases iterativas.

### Fase 1 — Descubrimiento

Auditoría, investigación, análisis de referencias, benchmarks iniciales e identificación de problemas.

### Fase 2 — Diseño

Evaluación de arquitecturas alternativas, selección tecnológica, contratos de datos, diseño del motor analítico y rediseño de producto.

### Fase 3 — Fundamentos

Implementación de la arquitectura seleccionada, infraestructura, almacenamiento, modelos de dominio y pipeline de datos.

### Fase 4 — Motor analítico

Implementación del núcleo de análisis, métricas, comparaciones, detección de patrones y validaciones estadísticas.

### Fase 5 — Coaching

Rediseño de la integración con IA, generación de evidencias, objetivos, evaluación y seguimiento longitudinal.

### Fase 6 — Experiencia de usuario

Rediseño integral del frontend, visualizaciones, dashboards y evaluación de Tauri.

### Fase 7 — Integración

Migración de datos, integración de componentes, compatibilidad, pruebas y automatización.

### Fase 8 — Optimización

Profiling, benchmarks, revisión de seguridad, mejora de rendimiento y eliminación de deuda técnica.

### Fase 9 — Validación independiente

Utiliza agentes que no hayan participado directamente en la implementación para realizar revisiones críticas del resultado.

Solicita revisiones de arquitectura, código, estadística, UX, seguridad y calidad.

Corrige los problemas detectados y repite las validaciones cuando sea necesario.

No consideres ninguna fase completada únicamente porque compile.

## 16. Persistencia y continuidad entre sesiones

Dada la magnitud del trabajo, asume que el desarrollo puede abarcar múltiples sesiones de Codex y límites de contexto o cuota.

Mantén documentación persistente dentro del repositorio con:

- Estado actual del proyecto.
- Arquitectura seleccionada.
- Plan de trabajo.
- Decisiones adoptadas.
- Tareas completadas.
- Tareas pendientes.
- Problemas conocidos.
- Resultados de benchmarks.
- Resultados de tests.
- Próximos pasos.
- Instrucciones para continuar el trabajo.

Actualiza AGENTS.md y la documentación pertinente para que futuras sesiones puedan retomar el desarrollo sin perder contexto ni repetir trabajo innecesariamente.

Deja el repositorio en estados coherentes y recuperables.

No dependas de la memoria de una única conversación.

## 17. Criterios de éxito

Consideraré que la reescritura ha sido exitosa cuando:

- La arquitectura sea objetivamente superior o esté mejor justificada.
- Rust se utilice donde proporcione beneficios reales.
- El motor analítico sea independiente, extensible y fiable.
- Los datos sean más precisos y contextualizados.
- El coach proporcione recomendaciones fundamentadas y accionables.
- La evolución competitiva pueda medirse correctamente.
- La experiencia de usuario sea significativamente superior.
- La aplicación sea completamente responsive.
- El rendimiento esté medido y optimizado.
- El proyecto sea más mantenible.
- El pipeline de GitHub funcione correctamente.
- No se hayan perdido funcionalidades valiosas ni datos existentes.
- Las limitaciones del producto estén identificadas y documentadas.
- Las mejoras puedan demostrarse mediante resultados verificables.

## 18. Instrucción final

No quiero únicamente un informe, una propuesta de arquitectura o una lista de recomendaciones.

Quiero que lleves a cabo el desarrollo.

Trabaja de manera autónoma, exhaustiva e iterativa. Utiliza los agentes paralelos disponibles para maximizar la calidad del resultado y realiza revisiones cruzadas.

No te detengas tras completar la auditoría inicial. Continúa con la implementación, integración, pruebas y corrección de los problemas detectados.

Si encuentras una solución superior a lo que hemos planteado, adóptala y justifícala.

Si una funcionalidad existente no tiene sentido, elimínala justificadamente.

Si falta una funcionalidad importante, diséñala e impleméntala.

Si una tecnología no aporta valor, descártala.

No declares implementadas funcionalidades que únicamente estén planificadas, simuladas o parcialmente desarrolladas.

Ante decisiones irreversibles o limitaciones de acceso, credenciales, políticas externas o disponibilidad de datos, conserva el estado recuperable del proyecto y documenta claramente el bloqueo.

El objetivo no es construir la aplicación más compleja posible, sino la mejor herramienta de análisis competitivo y coaching de League of Legends que podamos desarrollar con los recursos disponibles.

Prioriza, por este orden:

1. Corrección y fiabilidad de los datos.
2. Utilidad real para la mejora competitiva.
3. Calidad del motor analítico.
4. Experiencia de usuario.
5. Mantenibilidad.
6. Rendimiento y escalabilidad.
7. Coste y eficiencia operativa.

Comienza ahora por analizar exhaustivamente el repositorio, organizar los agentes disponibles y ejecutar el plan de transformación.
