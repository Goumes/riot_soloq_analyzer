# Design

## Context

El servicio Node local comparte la API de la web y conserva el perfil en SQLite. El candidato carga la clave de Riot desde Windows y la añade a las consultas salientes. El registro del producto está aprobado. El responsable confirmó una clave personal para el grupo privado reducido, custodiada por su backend. [Registro y continuidad](../2026-12-18-streamline-desktop-delivery/evidence/riot-registration.md).

## Goals / Non-Goals

- Permitir sincronizar a una persona invitada sin registro ni inicio de sesión y conservar la revisión, copias y restauración en el equipo.
- Limitar el servicio remoto a autorización, consultas de ingesta y gestión de cuota. La web alojada y el almacenamiento remoto de perfiles quedan diferidos.

## Decisions

1. **Servicio de ingesta independiente.** El empaquetado del grupo configura un origen HTTPS de SoloQ Lab. El servicio local solicita operaciones tipadas de Account-V1, League-V4 y Match-V5. El backend valida solicitud, identidad y permisos antes de construir los hosts y rutas desde su catálogo de plataformas y regiones. Reutiliza el contrato de ingesta y limita entradas, paginación, tiempo de respuesta y tamaño. La conexión de Riot se autentica exclusivamente desde el backend. Data Dragon sigue sirviendo recursos públicos y el servicio local guarda los resultados de sincronización que acepta el normalizador.
2. **Acceso por instalación.** Al sincronizar por primera vez, el proceso local genera 32 bytes aleatorios y los protege con DPAPI para el usuario de Windows. El responsable autoriza únicamente su huella SHA-256 y sus cuentas en el backend. El cliente presenta la credencial sólo al origen HTTPS configurado, sin redirecciones. En cada solicitud se comprueban huella, permisos y relación con el historial. Un cambio de PUUID exige verificar de nuevo la identidad local. No hay registro, navegador ni inicio de sesión. Un proceso bajo el mismo usuario de Windows podría utilizar la credencial del equipo. Revocar su huella limita ese riesgo.
3. **Custodia y rotación.** El responsable inserta la clave directamente en el gestor de secretos del entorno autorizado. El backend lee el secreto en ejecución. La CI usa canarios sintéticos y sólo recibe los nombres de las configuraciones. Las respuestas, errores y métricas se depuran de secretos y el instalador no incluye valores de producción. Una rotación afecta al secreto del backend y permite que los clientes existentes sigan sincronizando. [Política de seguridad de Riot](https://developer.riotgames.com/docs/lol#developer-api-policy_security).
4. **Cuota y fallos.** Limitar las consultas por instalación y coordinar la cuota de la clave por región y ventana. El backend aplica la pausa indicada por Riot con independencia del número de instancias y devuelve al escritorio la información necesaria para reanudar. Las consultas fallidas conservan el progreso local confirmado. Las métricas se limitan a datos operativos agregados.
5. **Actualización del candidato.** Verificar un perfil procedente de la instalación personal, retirar el acceso del flujo de grupo a su clave anterior y conservar historial, notas y copias existentes. Probar con dos miembros y una identidad ajena. Preparar el instalador definitivo cuando el contrato nuevo esté integrado y su destino autorizado esté listo.

## Risks / Trade-offs

- Una clave común comparte cuota y disponibilidad. La coordinación por región y la limitación por instalación protegen el acceso del grupo.
- Cada equipo requiere autorización inicial del responsable. Una copia del instalador no concede acceso. El backend requiere gestión de secretos y un mecanismo compartido de membresía y cuotas. El adaptador Worker existente aporta patrones de despliegue y validación, y el almacén de perfiles sigue en SQLite local.
- Un fallo de autorización o del servicio deja disponible el histórico local y se comunica como un problema de sincronización. El plan de recuperación incluye rotar la clave y revocar una membresía sin reinstalar el cliente.

## Migration Plan

1. Implementar y comprobar el contrato y el transporte con instalaciones y Riot simulados.
2. Configurar el backend aislado en el destino autorizado y acreditar el esquema de credencial del grupo. Instalar el secreto por el gestor del entorno, rotarlo y comprobar continuidad.
3. Probar instalación limpia y actualización del candidato Windows conectado al backend. Conservar acta, huellas y evidencia en el proceso de entrega privada.
