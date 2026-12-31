## ADDED Requirements

### Requirement: Capturas opcionales por turno de revisión

Cada pregunta SHALL comenzar sin adjuntos. Solo a petición del usuario la aplicación SHALL preparar hasta tres capturas puntuales de la ventana de repetición seleccionada, mostrar sus instantes, permitir retirar cualquiera y enviar exclusivamente la selección confirmada con la pregunta. SHALL informar de que adjuntar imágenes puede consumir más cuota sin inventar costes ni disponibilidad.

#### Scenario: Selección parcial y seguimiento

- **WHEN** el jugador prepara tres capturas, descarta una y envía la pregunta
- **THEN** el turno incluye dos imágenes con sus tiempos y el siguiente no vuelve a adjuntar ninguna salvo nueva selección expresa
- **AND** se muestra el uso que comunique el proveedor o se indica su ausencia

#### Scenario: Cancelar o prescindir de capturas

- **WHEN** el jugador cancela la preparación, elimina todos los adjuntos o envía solo texto
- **THEN** no se envía ninguna imagen y preparar, quitar o cancelar capturas no inicia inferencia

#### Scenario: Modelo incompatible o capacidad desconocida

- **WHEN** el puente no puede confirmar que el modelo seleccionado admite imágenes
- **THEN** la revisión ofrece continuar por texto sin cambiar de modelo ni enviar el turno automáticamente

#### Scenario: Reintento de un turno visual

- **WHEN** se recupera una respuesta tras perder la conexión
- **THEN** se consulta el estado de la solicitud original sin iniciar otra inferencia ni reenviar sus imágenes

#### Scenario: Selección visual inválida o demasiado grande

- **WHEN** la selección no coincide con los segundos confirmados, incluye el desenlace en la fase inicial, contiene datos inválidos o el turno supera 2 000 000 bytes UTF-8
- **THEN** el puente SHALL rechazarla antes de iniciar una inferencia, sin registrar imágenes y sin reintentar por texto

#### Scenario: Aislamiento del turno visual

- **WHEN** el jugador confirma una selección compatible
- **THEN** el puente de escritorio SHALL comprobar la capacidad del modelo y usar un hilo efímero nuevo que ninguna pregunta posterior pueda reutilizar
