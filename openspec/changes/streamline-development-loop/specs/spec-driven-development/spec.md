## ADDED Requirements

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
