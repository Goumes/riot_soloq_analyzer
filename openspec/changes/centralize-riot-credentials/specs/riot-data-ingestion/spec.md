# Spec Delta

## ADDED Requirements

### Requirement: Custodia central de credenciales para el grupo

El servicio de sincronización SHALL obtener la clave de Riot desde un gestor de secretos configurado por el responsable y enviarla únicamente a los endpoints de Riot autorizados. La clave SHALL quedar fuera de Git y su historial, logs, artefactos de CI, instaladores, respuestas a usuarios y copias. El responsable SHALL poder rotarla sin sustituir el instalador.

#### Scenario: Rotar la clave del servicio

- **WHEN** se sustituye la clave en el gestor de secretos del backend
- **THEN** las siguientes consultas autorizadas se autentican con el nuevo valor y las instalaciones existentes mantienen su capacidad de sincronizar
- **AND** ninguna respuesta ni registro contiene el valor nuevo o el anterior

### Requirement: Autorización del servicio de sincronización

El servicio SHALL comprobar identidad de instalación, permiso vigente y autorización de la cuenta del perfil antes de consultar Riot. SHALL exigir una relación acreditada entre cada partida solicitada y el historial de una cuenta autorizada para esa instalación antes de consultar su detalle o cronología. SHALL aceptar únicamente las operaciones de ingesta autorizadas y encaminar las plataformas y regiones con su propio catálogo.

#### Scenario: Solicitud sin permiso o fuera del contrato

- **WHEN** la credencial de instalación falta, no es válida o corresponde a una membresía revocada, o cuando una solicitud incluye una operación, plataforma o destino ajenos al contrato
- **THEN** el servicio rechaza la consulta sin enviar tráfico a Riot ni revelar información de otro miembro

#### Scenario: Miembro solicita un recurso de otro perfil

- **WHEN** una instalación autorizada solicita rango o historial de una cuenta que el responsable autorizó únicamente para otro miembro, o pide el detalle o la cronología de una partida sin relación acreditada con una de sus cuentas autorizadas
- **THEN** el servicio rechaza la consulta sin enviar tráfico a Riot ni revelar información del otro perfil

### Requirement: Cuotas del servicio de sincronización

El servicio SHALL limitar el consumo por instalación y coordinar las cuotas y las pausas de la clave entre los miembros que la usan.

#### Scenario: Agotar la cuota durante sincronizaciones concurrentes

- **WHEN** el límite de una ventana compartida se alcanza o Riot solicita una pausa para una ruta
- **THEN** el servicio impide las nuevas consultas afectadas hasta el vencimiento correspondiente y comunica la espera
- **AND** la instalación conserva el punto de reanudación previamente confirmado
