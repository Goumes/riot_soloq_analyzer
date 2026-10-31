# SoloQ Lab en Windows

La aplicación completa debe ejecutarse en el mismo Windows que League para acceder
a sus repeticiones. El lanzador inicia la web, el coach y la integración con el juego.

## Iniciar

Necesitas **Node.js >=22.13 con npm** y **Python >=3.12** instalados en Windows.
No utilices los ejecutables del contenedor o de WSL. El lanzador comprueba los
requisitos y muestra qué falta si no puede continuar.

1. Extrae el proyecto o el paquete de traslado en una carpeta nueva de Windows.
2. Abre **Iniciar SoloQ Lab.cmd**.
3. Espera a que prepare la instalación la primera vez y abra el navegador.
4. Mantén esa ventana abierta mientras utilizas la aplicación; al cerrarla se
   detienen sus procesos.

Los siguientes arranques reutilizan las dependencias. Al actualizar el código,
se compila lo necesario; si cambian las dependencias, se vuelve a preparar la
instalación. El motor de coaching está fijado en el archivo de dependencias y se
instala automáticamente, sin instalación global de Codex.

Si el puerto habitual está ocupado, el lanzador elige otro libre y abre la URL
correcta. El runtime interno también usa un puerto local privado y solo acepta
solicitudes autenticadas desde la aplicación.

La cuenta de ChatGPT de Windows puede requerir iniciar sesión desde **Coach de IA**.
Ese acceso no se copia del contenedor. La clave de Riot se conserva en
`web/.dev.vars`, que permanece privado. La carpeta de League se puede guardar
desde **Datos y conexiones**, y afecta a todos los entrenamientos.

## Trasladar datos del contenedor

Con SoloQ Lab detenido en el contenedor, ejecuta:

```bash
npm run package:windows
```

El comando muestra una ruta bajo `backups/windows-.../SoloQ-Lab-Windows.zip`.
Descarga ese archivo a Windows y extráelo en una carpeta nueva. Incluye el código,
las cuentas, partidas, objetivos, notas, conversaciones, borradores, preferencias
y la configuración de Riot. Las bases SQLite se copian con instantáneas verificadas
junto a los objetos de las partidas. Se excluyen Git, los entornos instalados,
los logs y las credenciales de ChatGPT.

**El paquete contiene datos y configuración privados de tu instalación.** Guárdalo
como respaldo personal; no lo publiques ni lo subas a un repositorio.

Después del traslado, utiliza la instalación de Windows como tu aplicación habitual.
Si copias carpetas manualmente, conserva `web/.wrangler/state/`, `.coach_runtime/`
y `web/.dev.vars`. No compartas `node_modules`, `.venv` ni `.venv-windows` entre
Windows y Linux. El lanzador mantiene un entorno Python independiente para Windows.

Un bloqueo de instancia evita instalar, compilar o arrancar dos veces en la misma
carpeta. Detén la instancia del contenedor antes de reutilizar esa carpeta en Windows.
