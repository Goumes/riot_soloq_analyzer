# Arquitectura de la web privada

React y Vite comparten interfaz y API en un Cloudflare Worker. El navegador carga el espacio autenticado por HTTPS. D1 guarda los perfiles y los datos del entrenamiento. Las partidas completas y las instantáneas del chat se almacenan por bloques para respetar el límite de 2 MB por registro. Las escrituras de una partida y sus bloques se agrupan en la misma operación de D1.

## Acceso y datos

Las pruebas de acceso alojado emulan Cloudflare Access para comprobar el aislamiento. El servidor verifica la firma, el emisor, la audiencia, la caducidad y el identificador de usuario del token, y deriva el identificador del espacio del usuario verificado. Cada selección de perfil se verifica contra ese espacio y las consultas de partidas, notas, conversaciones y copias usan el perfil autorizado. Las escrituras alojadas exigen el origen de la aplicación. El Worker preparado se queda sin rutas mientras se integra el acceso de producción.

Las respuestas con datos personales llevan `Cache-Control: private, no-store`. La página alojada aplica una política de contenido que solo admite scripts del mismo origen y limita las conexiones del navegador. Los archivos de vídeo locales se abren en el navegador. Los VOD enlazados se cargan desde su plataforma.

La API de Riot recibe la clave de la aplicación desde un secreto del Worker. El navegador solo recibe si la conexión está configurada. El flujo de importación acepta la copia JSON del jugador. Las credenciales del cliente de League, la clave de Riot y las sesiones de ChatGPT quedan fuera del formato de intercambio.

## Coach y cuenta personal

La aplicación local sigue usando el puente de Codex en loopback. La sesión de ChatGPT y sus credenciales se gestionan en el equipo de la persona. El chat local mantiene su catálogo, esfuerzo y cuota según lo que informa ese proveedor. Los callbacks están restringidos al modo local y requieren el secreto del puente.

Para usar los planes personales en la web se necesita la integración oficial de Sign in with ChatGPT para aplicaciones alojadas. La identidad que abre el espacio y el permiso de uso del plan de ChatGPT son autorizaciones separadas. Hasta que esa integración esté disponible, la modalidad alojada permite consultar el historial en un entorno de prueba autenticado y comunica el bloqueo al intentar activar el Coach. [OpenAI Docs sobre el acceso alojado](https://developers.openai.com/siwc/token-sharing-open-source) · [Autenticación local de Codex](https://learn.chatgpt.com/docs/app-server#auth-endpoints).

## Superficie de despliegue

Para producción se utiliza un D1 nuevo. Se importa solo el archivo seleccionado por cada persona desde su propio espacio. Los datos locales anteriores y las copias del PC se quedan en su almacenamiento original hasta ese paso. El alojamiento de prueba usa el modo local explícito en HTTP y loopback. La configuración de despliegue aloja solo HTTPS y no incluye ese modo.

[Guía de despliegue privado](releases.md)
