# SoloQ Lab

Espacio privado de coaching de League of Legends para usar desde el navegador del PC o del móvil. Guarda partidas, objetivos, reflexiones, rango y conversaciones en un espacio por persona. Al volver con el mismo acceso, recuperas el perfil y el progreso guardado.

## Desarrollo

Con Node.js 22.20 o posterior:

```bash
npm run setup
npm run spec:setup
npm run build
npm start
```

Consulta [AGENTS.md](AGENTS.md) para el flujo de cambios y [Desarrollo con OpenSpec](docs/spec-driven-development.md) para el trabajo en paralelo, las verificaciones y la actualización de la CLI.

Abre <http://127.0.0.1:5173>. El servidor se limita a la interfaz local. Para desarrollo con recarga, copia `web/.dev.vars.example` a `web/.dev.vars` si aún no existe y ejecuta `npm run dev`. La importación, el plan y la consulta del progreso funcionan con una copia de datos. Para usar el Coach con tu cuenta personal de ChatGPT desde el navegador local, instala Python 3.12, ejecuta `npm run coach:setup` una vez y deja `npm run coach` activo en otra terminal. El selector y la cuota usan el catálogo de la sesión conectada en ese equipo.

## Traer tu progreso de Windows

1. En la aplicación instalada, abre **Datos y conexiones → Respaldo completo** para cada perfil que quieras trasladar.
2. Entra en tu espacio web. Para el primero puedes usar **Datos y conexiones → Importar análisis**. Para otro perfil usa **Añadir cuenta** y selecciona el respaldo de ese perfil.
3. Comprueba la cuenta de Riot, las partidas, el plan y una conversación. Abre después la misma dirección en el móvil e inicia sesión con el mismo acceso.

Los respaldos completos incluyen partidas y cronologías, rango, objetivos, notas, sesiones, conversaciones y preferencias. El formato se importa sin copiar la configuración del PC. Los archivos se suben solo cuando tú los seleccionas. Conserva el respaldo en un lugar privado.

La copia completa v3 admite hasta 1.500 partidas y 25 MiB, dentro del presupuesto de la transacción. Los historiales v3 admiten hasta 1.000 partidas por archivo. En un perfil existente, la restauración añade los registros de coaching que faltan y conserva sus ediciones. El alta desde un respaldo recupera el contexto completo de la copia.

La pestaña **Vídeo** conserva los enlaces a VOD, el desfase y la opción de abrir un archivo de vídeo en el navegador. El historial de Riot usa Riot ID y región, y la clave de la aplicación se configura en el servidor.

## Alojamiento y verificación

Consulta [Desplegar la web privada](docs/releases.md) y [Límites de seguridad y privacidad](docs/architecture.md). La base web está preparada para Workers Free y D1. El objetivo es 0 € de alojamiento dentro del plan gratuito. La integración de acceso para las cuentas invitadas sigue pendiente.

```bash
npm run repo:setup
npm run typecheck
npm run lint
npm test
npm run build
npm --prefix web exec playwright install chromium
npm run test:e2e
```

Las pruebas de navegador usan una base local y descartable. Las reglas de protección del repositorio siguen descritas en [Seguridad del repositorio](docs/repository-security.md).

## Licencia

El código original de SoloQ Lab se distribuye bajo la [licencia MIT](LICENSE).
Las dependencias, los materiales de terceros, los datos y las marcas de Riot Games conservan sus propios términos y derechos. La licencia no concede derechos sobre ellos.

SoloQ Lab is not endorsed by Riot Games and does not reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
