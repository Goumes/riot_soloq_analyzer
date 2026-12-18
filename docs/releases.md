# Alojamiento privado de SoloQ Lab

Esta guía conserva el procedimiento del prototipo web. Para el producto actual, consulta el [diseño de entrega privada de escritorio](../openspec/changes/archive/2026-12-18-streamline-desktop-delivery/design.md) y los [comandos locales de Windows](desktop-local.md).

Cloudflare ofrece Workers Free sin tarjeta e incluye D1 en ese plan. Podemos usar el subdominio `workers.dev` de la cuenta para alojar SoloQ Lab por 0 €. D1 Free permite hasta 500 MB por base. Si se agota la cuota gratuita, se limitan las peticiones o las escrituras según el límite alcanzado. [Workers Free](https://www.cloudflare.com/products/workers/) · [Cuotas de D1](https://developers.cloudflare.com/d1/platform/limits/) · [Subdominio workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/).

## Preparar Cloudflare

1. Crea una cuenta de Cloudflare, entra en **Workers & Pages** y elige el subdominio `workers.dev`.
2. En **D1 SQL Database**, crea una base llamada `soloq-lab-web`. Guarda su ID para conectarla al Worker con el binding `DB`. [Crear una base D1](https://developers.cloudflare.com/d1/get-started/).

## Preparar el Worker sin publicarlo

Autentica Wrangler en el navegador, selecciona una cuenta con Workers Free y define `CLOUDFLARE_ACCOUNT_ID` y `SOLOQ_D1_DATABASE_ID` con los identificadores de la cuenta y la base. Los identificadores sirven para seleccionar los recursos. Wrangler gestiona la sesión de Cloudflare mediante OAuth.

```bash
npm run build
npm run deploy -- --prepare
```

El comando aplica las migraciones a D1 y prepara el Worker con las rutas y vistas previas desactivadas. Esto permite configurar la infraestructura antes de integrar el acceso de los jugadores. Cloudflare Zero Trust queda fuera de este flujo porque su alta gratuita pide datos de pago. [Alta en Zero Trust](https://developers.cloudflare.com/cloudflare-one/setup/).

## Requisitos para la publicación

La web debe gestionar su sesión y limitar la entrada a las cuentas invitadas. Firebase Authentication en el plan Spark es una alternativa sin tarjeta para permitir el acceso con cualquier correo, verificación y recuperación de contraseña. Esta integración queda pendiente. Antes de habilitar `workers.dev`, prueba que la misma cuenta recupera su progreso en dos dispositivos y que otra cuenta no puede acceder a ese espacio. [Plan Spark](https://firebase.google.com/pricing) · [Acceso por correo en Firebase](https://firebase.google.com/docs/auth/web/password-auth).

El uso del plan de ChatGPT para el Coach alojado depende de una autorización independiente de OpenAI. El Coach local conserva la sesión personal del jugador en el equipo donde se ejecuta. [Uso del plan en apps alojadas](https://developers.openai.com/siwc/token-sharing-open-source).

La clave de Riot para consultar el historial se configura como secreto del Worker antes de abrir la web. Cada persona importa su respaldo desde su propia sesión. [Secretos en Workers](https://developers.cloudflare.com/workers/configuration/secrets/) · [Traer el progreso de Windows](../README.md#traer-tu-progreso-de-windows).

## Comprobar el paquete

Desde la raíz, con las dependencias instaladas:

```bash
npm run build
npm run deploy -- --dry-run
```

El ensayo usa un identificador de D1 de prueba y se ejecuta sin cuenta de Cloudflare, sin publicar y sin migrar datos remotos.
