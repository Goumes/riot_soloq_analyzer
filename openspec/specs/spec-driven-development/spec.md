# spec-driven-development Specification

## Purpose

Mantener un flujo reproducible para planificar, verificar, integrar y reanudar cambios del producto con OpenSpec y Codex.

## Requirements

### Requirement: Instalación reproducible

El repositorio SHALL fijar la CLI oficial OpenSpec y ofrecer la instalación local de sus skills para Codex.

#### Scenario: Preparación de una copia limpia

- **WHEN** se instalan las dependencias con el lockfile y se ejecuta la preparación de OpenSpec
- **THEN** la CLI informa la versión fijada y Codex dispone del router y las skills del perfil elegido

### Requirement: Verificación antes del archivo

El flujo SHALL comprobar la estructura de las especificaciones, los cambios y las tareas archivadas. Cada cambio de comportamiento SHALL aportar las pruebas funcionales correspondientes.

#### Scenario: Detección de un cambio archivado con tareas abiertas

- **WHEN** la validación del repositorio encuentra un cambio archivado con alguna tarea pendiente
- **THEN** la comprobación de OpenSpec falla

#### Scenario: Detección de una especificación inválida

- **WHEN** se valida una especificación con un requisito sin escenarios
- **THEN** la comprobación de estructura falla

### Requirement: Continuidad y coordinación

El repositorio SHALL permitir localizar las capacidades afectadas, dependencias, tareas y decisiones de cada cambio sin recurrir a conversaciones anteriores. El procedimiento SHALL identificar el objetivo vigente, la siguiente tarea autorizada y viable, su alcance y su verificación. El cierre SHALL conservar una referencia recuperable y el estado de la evidencia.

#### Scenario: Selección de la siguiente tarea

- **WHEN** un agente empieza una sesión desde una copia del repositorio
- **THEN** puede localizar desde AGENTS.md las especificaciones, los cambios activos, sus tareas y las dependencias que condicionan la próxima tarea
- **AND** puede identificar el objetivo vigente, el alcance autorizado y cómo verificar la primera tarea viable, o el impedimento concreto si no puede avanzar
- **AND** puede distinguir los cambios pausados, aplazados o bloqueados del trabajo disponible

#### Scenario: Reanudación con evidencia previa

- **WHEN** otra sesión retoma una tarea registrada en el repositorio
- **THEN** encuentra el ID de tarea, la rama o SHA, el resultado y la evidencia de las comprobaciones realizadas, y el siguiente paso o bloqueo
- **AND** puede determinar qué resultados siguen siendo aplicables a la revisión retomada

### Requirement: Ajuste del esfuerzo de desarrollo

El procedimiento SHALL priorizar comprobaciones deterministas, ajustar modelo y esfuerzo a la incertidumbre y al coste de error cuando el entorno lo permita, y reservar la delegación para revisiones independientes imprescindibles o comprobaciones especializadas que puedan cambiar una decisión relevante.

#### Scenario: Tarea acotada o aumento de incertidumbre

- **WHEN** el agente evalúa una tarea acotada con aceptación clara o identifica una decisión de alto impacto durante su ejecución
- **THEN** el procedimiento indica el nivel inicial y cuándo subirlo y reducirlo en función de la decisión pendiente

#### Scenario: Selección de modelo fija

- **WHEN** la sesión no permite cambiar el modelo o el esfuerzo
- **THEN** el procedimiento permite continuar con la selección efectiva y dejar un punto recuperable si compensa cambiar de sesión

#### Scenario: Revisión que requiere delegación

- **WHEN** el agente principal determina que la evidencia disponible no basta y que una revisión imprescindible o comprobación especializada podría cambiar una decisión relevante
- **THEN** el encargo al subagente identifica la pregunta, los archivos y la evidencia existente
- **AND** la decisión y su verificación quedan a cargo del agente principal

### Requirement: Integración por PR con controles nativos

El repositorio SHALL integrar trabajo mediante PR en `develop` y promover hitos estabilizados mediante PR de `release/*` a `master`. GitHub SHALL requerir `soloq-ci` y `specs` para el candidato con la base vigente y gestionar el auto-merge y el borrado de ramas integradas con sus funciones nativas.

#### Scenario: Candidato auditado con checks pendientes

- **WHEN** se activa el auto-merge para el candidato revisado de una PR
- **THEN** GitHub espera a que se cumplan los requisitos de la rama antes de integrar
- **AND** la PR registra el SHA revisado y, para cambios funcionales, el alcance y resultado de la revisión independiente

#### Scenario: Integración de una promoción

- **WHEN** se promueve una rama de release con correcciones exclusivas
- **THEN** el flujo conserva las ramas permanentes y permite reintegrar las correcciones en `develop` mediante PR

### Requirement: Verificación selectiva y reutilizable

CI SHALL emitir los checks requeridos de cada PR y ejecutar las comprobaciones de las superficies afectadas mediante los mismos comandos que la verificación local. SHALL cancelar la validación ordinaria sustituida y ejecutar la cobertura completa cuando la clasificación sea incierta.

#### Scenario: Cambio documental comprobable

- **WHEN** una PR solo modifica documentación Markdown y CI dispone de una base verificable
- **THEN** `specs` ejecuta la comprobación OpenSpec y `soloq-ci` se emite tras comprobar que las omisiones coinciden con la clasificación

#### Scenario: Cambio funcional o clasificación incierta

- **WHEN** la PR cambia una entrada de producto o CI no puede determinar su alcance con certeza
- **THEN** CI ejecuta las comprobaciones pertinentes al cambio conocido o toda la batería ordinaria si el alcance es incierto

#### Scenario: Comprobación requerida fallida u omitida

- **WHEN** la clasificación falla o una comprobación aplicable falla, se cancela o queda omitida
- **THEN** `soloq-ci` impide que la revisión satisfaga la regla de integración

#### Scenario: Selección de la validación Windows

- **WHEN** la revisión afecta al host, al ciclo de procesos o al empaquetado Windows
- **THEN** la CI requiere el ensayo nativo con datos sintéticos sobre el candidato y añade el ensayo del instalador si la superficie de empaquetado cambió
- **AND** una revisión con base verificable y sin cambios en esas superficies puede omitir los ensayos Windows

#### Scenario: Reanudar una validación pendiente

- **WHEN** se reanuda el trabajo mientras una comprobación condiciona la integración
- **THEN** la evidencia identifica el SHA y el run y permite esperar su resultado o consultar el fallo mediante una operación acotada

### Requirement: Preparación y verificación local del escritorio

El repositorio SHALL ofrecer comandos documentados para preparar, ejecutar y verificar la aplicación compartida en Linux con navegador y en Windows con WebView2. El flujo SHALL permitir verificar la compilación optimizada existente con datos sintéticos aislados del perfil de desarrollo y del perfil de producción.

#### Scenario: Verificación optimizada desde un clon preparado

- **WHEN** se solicita comprobar una build local ya preparada en el entorno correspondiente
- **THEN** se utiliza esa build y la sesión de verificación dispone de sus propios datos y perfil

### Requirement: Publicación verificable de hitos Windows

Un tag de hito autorizado SHALL disparar la entrega privada del instalador Windows x64 del commit etiquetado tras verificar instalación, actualización y recuperación. Una omisión de la prueba de interrupción SHALL requerir una decisión del responsable vinculada al tag, run y SHA-256. La entrega SHALL incluir versión, changelog, SHA del commit y SHA-256 de los bytes comprobados.

#### Scenario: Hito verificado

- **WHEN** el candidato etiquetado supera las comprobaciones con el instalador construido para ese tag
- **THEN** el workflow entrega exactamente el instalador comprobado con su procedencia y huella en un destino de acceso restringido

#### Scenario: Interrupción omitida con autorización

- **WHEN** la actualización se completó en destino y el plan del tag documenta la decisión del responsable de omitir la interrupción para los mismos bytes y run del acta
- **THEN** el flujo acepta la omisión explícita en el acta, exige la evidencia restante y rechaza reutilizar la omisión para otro instalador

#### Scenario: Fallo o reintento de publicación

- **WHEN** el tag es inválido, una comprobación falla o se repite la entrega de un tag
- **THEN** un candidato inválido o fallido queda sin publicación y un release existente no se duplica ni se sustituye por bytes distintos

#### Scenario: Presupuesto de apertura del producto instalado

- **WHEN** se acepta un instalador Windows x64 para entregar un hito
- **THEN** la evidencia del instalador identifica su SHA-256, el equipo y las muestras desde el lanzamiento hasta que el perfil está listo
- **AND** acredita una primera apertura inferior a 3 s y reaperturas inferiores a 1,5 s

### Requirement: Retención de evidencia y versiones

El flujo SHALL usar una caducidad de 14 días para informes temporales de escritorio y conservar las versiones estables, hitos protegidos y tags. La revisión de retención SHALL proteger los instaladores y copias necesarios para recuperar un perfil.

#### Scenario: Publicación con versiones antiguas

- **WHEN** se prepara una nueva entrega y se evalúa la retención
- **THEN** el inventario distingue artefactos temporales, candidatos, versiones estables y referencias de recuperación
- **AND** la entrega conserva los instaladores estables y la evidencia necesaria para volver a una versión funcional

### Requirement: Preparación verificable de la copia de trabajo

El flujo SHALL informar de los requisitos disponibles y ausentes para la tarea, distinguir herramientas opcionales y permitir repetir la preparación conservando ediciones, datos locales y hooks personalizados.

#### Scenario: Preparación parcial

- **WHEN** la copia tiene OpenSpec pero falta el escáner o hay hooks personalizados
- **THEN** el diagnóstico identifica el paso pendiente para publicar y permite consultar el plan local conservando la configuración del usuario

### Requirement: Prioridad reproducible al reanudar

El resumen local SHALL identificar el cambio prioritario, su primera tarea viable y el criterio de aceptación según el roadmap y las tareas. SHALL señalar dependencias sin resolver y discrepancias de planificación que impidan elegir con seguridad.

#### Scenario: Dos copias con fechas distintas

- **WHEN** dos sesiones sin red consultan la misma revisión con fechas de archivo distintas
- **THEN** obtienen la misma prioridad y el mismo impedimento si existe, y distinguen la última base conocida de una sincronización confirmada

#### Scenario: Dependencia rota o circular

- **WHEN** una referencia necesaria falta, forma un ciclo o dirige a un plan retirado
- **THEN** la comprobación identifica el origen y destino del problema y evita recomendar el trabajo afectado

### Requirement: Validación explicable por revisión

El flujo SHALL mostrar las comprobaciones necesarias y el motivo de cada omisión según la base, la revisión y las superficies modificadas. SHALL distinguir resultados locales, pendientes remotos y resultados del candidato integrado.

#### Scenario: Propuesta exclusivamente documental

- **WHEN** la diferencia verificada solo contiene planes de OpenSpec y sus metadatos declarativos válidos
- **THEN** se validan estructura, referencias y coherencia del plan y se justifican las omisiones de pruebas de producto

#### Scenario: Alcance mixto o desconocido

- **WHEN** se añaden entradas ejecutables, se renombra un contrato o falta una base fiable
- **THEN** se combinan las comprobaciones de todas las superficies afectadas o se solicita la batería conservadora si existe incertidumbre

#### Scenario: Calidad del cambio

- **WHEN** la revisión modifica archivos con formato comprobable o dependencias declaradas
- **THEN** el plan incluye los controles de formato o de dependencias y licencias que correspondan e identifica las excepciones pendientes

#### Scenario: Cambia el candidato

- **WHEN** se reanuda una PR cuyo SHA o base difiere del registro anterior
- **THEN** se identifica la revisión vigente y se exige verificar los checks correspondientes antes de acreditar el merge

### Requirement: Verificación independiente de los criterios de producto

La verificación por hito SHALL conservar una revisión de referencia recuperable y evidencia por criterio de corrección, utilidad, experiencia, rendimiento, seguridad y preservación de datos. El dictamen SHALL registrar método, tamaño y entorno, revisión independiente y límites pendientes. La aceptación individual de Windows SHALL poder resolverse con la prueba del responsable y controles aplicables sin exigir jugadores externos ni dar por demostrada la utilidad sostenida.

#### Scenario: Evidencia insuficiente para un criterio

- **WHEN** solo existe evidencia sintética o el entorno autorizado requerido está bloqueado
- **THEN** el dictamen conserva el alcance demostrado, identifica el bloqueo y mantiene abierto el criterio que requiere evidencia adicional

#### Scenario: Aceptación de la entrega privada Windows

- **WHEN** se evalúa el candidato al canal privado Windows
- **THEN** el dictamen identifica el instalador, sus recorridos, los resultados y los criterios pendientes de fases posteriores, y exige evidencia del entorno que sirve cada capacidad evaluada

#### Scenario: Comparación entre hitos

- **WHEN** se contrasta una entrega con otra de distinto SHA o entorno
- **THEN** el dictamen identifica los recorridos comparables, limita las excepciones al paquete original y distingue las observaciones de jugadores de los ensayos sintéticos

#### Scenario: Prueba personal de una versión

- **WHEN** el responsable comunica en conversación que ha probado el recorrido personal en una versión identificada y se cumplen sus controles técnicos
- **THEN** se registra qué pudo hacer, qué dificultades tuvo y su decisión sobre esa versión, sin exigir un formulario, una segunda persona usuaria ni varias sesiones

#### Scenario: Una dificultad impide continuar

- **WHEN** el responsable no puede completar una acción esencial o indica que necesita cambios antes de aceptar la versión
- **THEN** se conserva el paso afectado, lo esperado y lo observado, se vincula la corrección a su requisito y se pide comprobar ese paso en el candidato corregido antes de aceptar

#### Scenario: Comentarios posteriores de otros jugadores

- **WHEN** el responsable decide compartir una versión y transmite las observaciones de otros jugadores
- **THEN** se separan por versión y recorrido, se agrupan los problemas repetidos y se conserva la distinción entre comentarios puntuales y evidencia longitudinal
