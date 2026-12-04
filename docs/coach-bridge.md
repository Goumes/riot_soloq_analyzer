# Coach de ChatGPT en la aplicación local

En una terminal ejecuta `npm run coach:setup` una vez con Python 3.12 disponible. Luego manten abierta `npm run coach` mientras usas la web local. El puente escucha en loopback. Solo la aplicación local puede invocar su autenticación y sus callbacks. El navegador recibe el catálogo y los límites disponibles para tu cuenta, junto con el progreso de cada conversación.

El backend remoto necesita una autorización distinta de Sign in with ChatGPT. Consulta [el estado del despliegue](releases.md) y [OpenAI Docs](https://developers.openai.com/siwc/token-sharing-open-source).
