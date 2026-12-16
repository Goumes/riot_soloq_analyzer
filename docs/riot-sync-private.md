# Sincronización de Riot para el grupo privado

SoloQ Lab inicia la sesión del grupo en el navegador del sistema. El proceso de escritorio conserva el token en memoria mientras se ejecuta. Windows sigue conservando los perfiles y el historial de partidas en SQLite. El servicio remoto autoriza peticiones de ingesta y guarda las relaciones mínimas para limitar las consultas a las cuentas y partidas autorizadas.

## Destino de pruebas

El servicio independiente usa Cloudflare Workers Free con Durable Objects SQLite. El [archivo de configuración](../web/wrangler.riot-sync.jsonc) deja desactivados el subdominio público y las vistas previas durante la preparación. El proveedor de sesión es una aplicación nativa y una API de Auth0. Usa Authorization Code con PKCE y registra la URL exacta `http://127.0.0.1:53682/riot-sign-in` en la aplicación nativa. Autoriza **User-Delegated Access** para esa aplicación en la API de SoloQ Lab. El Worker comprueba emisor, audiencia, firma RS256 y vigencia del token. [Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) · [Políticas de acceso a APIs de Auth0](https://auth0.com/blog/developers-guide-api-access-policies-auth0/).

Para empaquetar el servicio sin desplegarlo, usa el Wrangler fijado en el lockfile de web.

```bash
cd web
npx wrangler deploy --dry-run --config wrangler.riot-sync.jsonc
```

El operador configura en el Worker `RIOT_SYNC_ISSUER` con el origen HTTPS del tenant y `RIOT_SYNC_AUDIENCE` con el identificador de la API. Configura `RIOT_SYNC_MEMBERS` y `RIOT_API_KEY` mediante el gestor de secretos. La lista se actualiza al invitar o retirar a un miembro. El siguiente ejemplo usa valores sintéticos y muestra el formato de la lista.

```json
[
  {
    "subject": "auth0|synthetic-subject",
    "accounts": [
      { "platform": "euw1", "puuid": "synthetic-puuid", "name": "Jugador", "tag": "LAB" }
    ]
  }
]
```

Cada entrada vincula el `user_id` de Auth0 con los Riot ID y PUUID que el responsable autoriza. Obtén el PUUID con la credencial del producto desde un entorno autorizado. Mantén identificadores reales y claves fuera de Git y CI. Antes de habilitar la ruta, acredita el alcance autorizado por Riot. Sustituye la clave directamente en el gestor de secretos. Si el proveedor cambia el PUUID autorizado, actualiza la lista. El cliente pedirá abrir una sesión y verificará la correspondencia con el historial local antes de sustituir la identidad del perfil. [Secretos de Workers](https://developers.cloudflare.com/workers/configuration/secrets/).

## Instalador del grupo

Prepara un JSON local de configuración pública con `gateway` (origen HTTPS del Worker), `issuer` (origen HTTPS de Auth0), `audience` (identificador de la API) y `clientId` (identificador público de la aplicación nativa). La credencial de Riot sólo se configura en el Worker. En PowerShell de Windows ejecuta el empaquetado con estos argumentos además de los ya documentados para verificar el tag.

```powershell
./desktop/package-windows.ps1 -Version $version -ReleaseTag $tag -SourceRef $sourceRef -RequireRiotSync -RiotSyncConfig $publicConfig
```

En **Datos y conexiones**, abre la sesión de SoloQ Lab y sincroniza una cuenta invitada. Comprueba con un segundo miembro que la sesión no habilita recursos ajenos. Cierra la sesión o retira al miembro y comprueba que la sincronización se detiene y el historial guardado sigue disponible. El [cambio de entrega](../openspec/changes/streamline-desktop-delivery/tasks.md#4-publicar-por-hitos) conserva el ensayo de instalación, recuperación y rendimiento de los bytes definitivos.
