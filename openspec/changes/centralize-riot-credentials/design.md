# Design

## Context

El servicio Node local comparte la API de la web y conserva el perfil en SQLite. El candidato carga la clave de Riot desde Windows y la añade a las consultas salientes. El registro del producto está aprobado. Sigue pendiente acreditar que el régimen de la clave cubra el grupo y su custodia en un backend del responsable. [Registro y continuidad](../streamline-desktop-delivery/evidence/riot-registration.md).

## Goals / Non-Goals

- Permitir sincronizar a una persona invitada con un inicio de sesión de SoloQ Lab y conservar la revisión, copias y restauración en el equipo.
- Limitar el servicio remoto a autorización, consultas de ingesta y gestión de cuota. La web alojada y el almacenamiento remoto de perfiles quedan diferidos.

## Decisions

1. **Servicio de ingesta independiente.** El empaquetado del grupo configura un origen HTTPS de SoloQ Lab. El servicio local solicita operaciones tipadas de Account-V1, League-V4 y Match-V5. El backend valida solicitud, identidad y permisos antes de construir los hosts y rutas desde su catálogo de plataformas y regiones. Reutiliza el contrato de ingesta y limita entradas, paginación, tiempo de respuesta y tamaño. La conexión de Riot se autentica exclusivamente desde el backend. Data Dragon sigue sirviendo recursos públicos y el servicio local guarda los resultados de sincronización que acepta el normalizador.
2. **Acceso por invitación.** Usar el navegador del sistema y un proveedor de identidad compatible con OAuth para aplicación nativa. Validar PKCE y el estado de la respuesta en el flujo nativo. El backend verifica emisor, audiencia, caducidad y membresía vigente antes de admitir una operación. El responsable autoriza las cuentas de Riot que puede vincular cada miembro. El backend resuelve esa autorización a un identificador canónico y limita a esas cuentas las consultas de rango e historial. Un detalle o cronología requiere una relación acreditada con el historial de una cuenta autorizada para ese miembro. La sesión de sincronización tiene alcance propio y permanece bajo custodia del proceso local de confianza. El usuario ve su estado de sesión y puede desconectar. [OAuth para aplicaciones nativas](https://www.rfc-editor.org/rfc/rfc8252.html).
3. **Custodia y rotación.** El responsable inserta la clave directamente en el gestor de secretos del entorno autorizado. El backend lee el secreto en ejecución. La CI usa canarios sintéticos y sólo recibe los nombres de las configuraciones. Las respuestas, errores y métricas se depuran de secretos y el instalador no incluye valores de producción. Una rotación afecta al secreto del backend y permite que los clientes existentes sigan sincronizando. [Política de seguridad de Riot](https://developer.riotgames.com/docs/lol#developer-api-policy_security).
4. **Cuota y fallos.** Limitar las consultas por miembro y coordinar la cuota de la clave por región y ventana. El backend aplica la pausa indicada por Riot con independencia del número de instancias y devuelve al escritorio la información necesaria para reanudar. Las consultas fallidas conservan el progreso local confirmado. Las métricas se limitan a datos operativos agregados.
5. **Actualización del candidato.** Verificar un perfil procedente de la instalación personal, retirar el acceso del flujo de grupo a su clave anterior y conservar historial, notas y copias existentes. Probar con dos miembros y una identidad ajena. Preparar el instalador definitivo cuando el contrato nuevo esté integrado y su destino autorizado esté listo.

## Risks / Trade-offs

- Una clave común comparte cuota y disponibilidad. La coordinación por región y la limitación por miembro protegen el acceso del grupo.
- El proveedor de identidad y el alojamiento se eligen con una prueba de integración aislada. El backend requiere gestión de secretos y un mecanismo compartido de membresía y cuotas. El adaptador Worker existente aporta patrones de despliegue y validación, y el almacén de perfiles sigue en SQLite local.
- Un fallo de autorización o del servicio deja disponible el histórico local y se comunica como un problema de sincronización. El plan de recuperación incluye rotar la clave y revocar una membresía sin reinstalar el cliente.

## Migration Plan

1. Implementar y comprobar el contrato y el transporte con un proveedor de identidad y Riot simulados.
2. Configurar el backend aislado en el destino autorizado y acreditar el esquema de credencial del grupo. Instalar el secreto por el gestor del entorno, rotarlo y comprobar continuidad.
3. Probar instalación limpia y actualización del candidato Windows conectado al backend. Conservar acta, huellas y evidencia en el proceso de entrega privada.
