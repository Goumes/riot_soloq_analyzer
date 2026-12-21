# Spec Delta

## ADDED Requirements

### Requirement: Adopción basada en trabajo verificado

El flujo SHALL condicionar la adopción de la selección dinámica a una comparación reproducible con selección fija y con ajuste exclusivo del esfuerzo, manteniendo las mismas pruebas, autonomía y límites de confianza.

#### Scenario: Evidencia insuficiente

- **WHEN** la cuota no permite distinguir las alternativas, falta confirmación del cambio real, se pierde contexto o aumenta el retrabajo o la intervención humana
- **THEN** la variante afectada permanece desactivada y el informe identifica la limitación sin convertir tokens en cuota

#### Scenario: Cambio de modelo beneficioso

- **WHEN** cambiar de modelo supera de forma repetible a ambas alternativas en tareas aceptadas por punto porcentual consumido de la misma ventana, sin degradar calidad, continuidad ni autonomía
- **THEN** el informe permite ofrecer esa modalidad opcional y muestra también el consumo de entrada y la reutilización de caché por variante

### Requirement: Sesión local secuencial con suscripción

El orquestador SHALL operar exclusivamente con la sesión de ChatGPT y el proveedor autorizado de Codex, sin claves de API, compras, reinicios de cuota ni delegación. SHALL conservar las restricciones de ejecución y el acceso convencional a Codex CLI y OpenSpec.

#### Scenario: Acceso incompatible o agotado

- **WHEN** falta confirmación de la suscripción o del proveedor, se exige pago adicional o una ventana aplicable está agotada
- **THEN** se detiene antes de enviar trabajo, explica el motivo e indica el momento de reanudación si se conoce

#### Scenario: Cambio entre turnos

- **WHEN** dos tareas consecutivas requieren modelos distintos disponibles y la segunda depende de una decisión de la primera
- **THEN** la segunda comienza tras finalizar la primera en el mismo hilo, utiliza la decisión previa sin reenviar la conversación y permite verificar el cambio real
- **AND** no se inicia ningún turno para clasificar, ningún subagente ni una segunda ejecución simultánea

#### Scenario: Interrupción o solicitud de permisos

- **WHEN** se interrumpe la conexión con efectos pendientes o una operación requiere aprobación
- **THEN** se preservan los controles, se reconcilia el estado antes de continuar y nunca se repite automáticamente una acción de resultado incierto

#### Scenario: Uso convencional en Dev Container

- **WHEN** se omite la entrada opcional o el protocolo resulta incompatible
- **THEN** Codex CLI y los comandos de OpenSpec siguen disponibles con su configuración original y se informa de cualquier incompatibilidad detectada al solicitar el orquestador

### Requirement: Selección explicable y adaptativa

Cada decisión SHALL aplicar la política de esfuerzo vigente mediante reglas locales configurables según fase OpenSpec, complejidad, riesgo, bloqueos y cuota disponible, limitadas al catálogo y esfuerzos admitidos.

#### Scenario: Escalado y retorno

- **WHEN** una verificación mecánica descubre una decisión de migración de alto impacto o persiste un fallo técnico tras una corrección
- **THEN** el siguiente turno eleva la capacidad dentro del límite configurado o registra la decisión pendiente si no hay combinación suficiente
- **AND** al quedar solo verificaciones mecánicas vuelve al nivel adecuado sin omitir pruebas ni revisiones

#### Scenario: Presión de cuota

- **WHEN** una ventana entra en reserva
- **THEN** se favorece la alternativa de menor consumo acreditado que cubra el riesgo o se aplaza la tarea si ninguna lo cubre

#### Scenario: Medición incompleta o redirección

- **WHEN** falta una lectura de cuota, el servidor redirige el modelo o no confirma el esfuerzo
- **THEN** la vista distingue selección solicitada, configuración observada y ejecución confirmada, indica el motivo y marca cada dato ausente como desconocido conservando ceros válidos
- **AND** el registro local opcional excluye mensajes, respuestas, credenciales, identificadores personales y contenido del repositorio
