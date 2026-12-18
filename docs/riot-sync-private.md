# Sincronización de Riot para el grupo privado

SoloQ Lab se abre sin registro ni inicio de sesión. El historial y los perfiles se conservan en SQLite local. Solo se necesita autorización del equipo para sincronizar. El instalador es común y no incluye secretos.

## Autorizar un equipo

En **Datos y conexiones**, pulsa **Ver identificador del equipo**. Comparte con el responsable únicamente ese identificador público. También se genera al intentar sincronizar. Windows protege la credencial aleatoria de 32 bytes mediante [DPAPI](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata) en `sync-device.dpapi`. Cada usuario de Windows tiene la suya. Un proceso que actúe como ese usuario podría utilizarla. Si el equipo se pierde, elimina su huella de la lista de acceso. Para reemplazar una credencial comprometida, revoca primero la huella y con la aplicación cerrada retira el archivo protegido. Autoriza después la nueva huella.

## Destino de pruebas

El Worker usa Durable Objects SQLite para cuotas y permisos de partidas. El archivo de Wrangler desactiva por defecto la ruta pública y las vistas previas. En el ensayo autorizado se habilitó únicamente la dirección HTTPS de workers.dev. Tras desplegar, comprueba la ruta y que una solicitud sin credencial a `/v1/device` devuelve 401. Una lista de permisos vacía mantiene cerrada la sincronización.

Para empaquetar el servicio sin desplegarlo, usa el Wrangler fijado en el lockfile de web.

```bash
cd web
npx wrangler deploy --dry-run --config wrangler.riot-sync.jsonc
```

El responsable configura `RIOT_SYNC_MEMBERS` y `RIOT_API_KEY` mediante el gestor de secretos de Cloudflare. Ejemplo sintético de la lista de equipos autorizados.

```json
[
  {
    "subject": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "accounts": [
      { "platform": "euw1", "puuid": "synthetic-puuid", "name": "Jugador", "tag": "LAB" }
    ]
  }
]
```

Cada entrada vincula la huella SHA-256 del equipo (`subject`) con los Riot ID y PUUID que el responsable autoriza. Obtén el PUUID con la credencial del producto desde un entorno autorizado. Mantén identificadores reales y claves fuera de Git y CI. Antes de habilitar la ruta, acredita el alcance autorizado por Riot. Sustituye la clave directamente en el gestor de secretos. El secreto de equipos contiene la lista completa. Al actualizarla, conserva las demás entradas autorizadas. La propagación puede tardar varios segundos. Comprueba el 401 del equipo retirado antes de dar por efectiva la revocación. Si el proveedor cambia el PUUID autorizado, actualiza la lista. El cliente verificará la correspondencia con el historial local antes de sustituir la identidad del perfil. [Secretos de Workers](https://developers.cloudflare.com/workers/configuration/secrets/).

## Instalador del grupo

La configuración pública del instalador es un JSON con un único campo, por ejemplo `{"gateway":"https://sync.example.invalid"}`. En el canal privado se almacena en la variable `SOLOQ_RIOT_SYNC_CONFIG`. Para empaquetar desde PowerShell utiliza el archivo público con los argumentos de verificación del tag.

```powershell
./desktop/package-windows.ps1 -Version $version -ReleaseTag $tag -SourceRef $sourceRef -RequireRiotSync -RiotSyncConfig $publicConfig
```

Vincula el Riot ID y sincroniza. Comprueba con un segundo equipo que los permisos están aislados. Revoca la primera huella y comprueba que la sincronización se detiene y el historial sigue disponible. Tras la autorización, pulsa **Refrescar partidas** para reanudar. El [cambio de entrega](../openspec/changes/archive/2026-12-18-streamline-desktop-delivery/tasks.md#4-publicar-por-hitos) conserva el ensayo de instalación, recuperación y rendimiento de los bytes definitivos.
