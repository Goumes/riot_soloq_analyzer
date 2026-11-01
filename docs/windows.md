# SoloQ Lab para Windows

## Instalar

1. Abre [la última release](https://github.com/Goumes/riot_soloq_analyzer/releases/latest).
2. Descarga **SoloQ-Lab-Setup-<versión>-x64.exe** y ejecútalo.
3. Abre **SoloQ Lab** desde el escritorio o el menú Inicio.

No necesitas Node, Python, npm, Codex ni Companion instalados. El instalador
incluye todos los runtimes, el navegador y el servidor local. No descarga
dependencias durante la instalación o el primer arranque. League debe estar
instalado y abierto en el mismo equipo para utilizar las repeticiones. Riot y
ChatGPT necesitan conexión a sus servicios y sus correspondientes credenciales.

La aplicación funciona en Windows 10/11 x64. El instalador se ejecuta para tu
usuario y no necesita privilegios de administrador. Si no se ha configurado un
certificado de firma en la distribución, Windows puede mostrar SmartScreen;
las releases incluyen SHA256SUMS.txt para verificar el archivo descargado.

## Conservar la instalación anterior

Necesitas una copia privada de tus datos. El repositorio descargado de GitHub
no contiene las bases de datos ni credenciales: están excluidas de Git.
No ejecutes los scripts de la versión anterior ni instales herramientas de desarrollo.

1. Cierra la aplicación anterior y el antiguo Companion.
2. En la aplicación instalada, abre **Datos y conexiones**.
3. Pulsa **Importar copia ZIP** y selecciona el ZIP privado de respaldo, sin extraerlo.
   Si ya lo extrajiste, pulsa **Importar instalación anterior** y elige la carpeta
   del proyecto o su carpeta `web`. También se admite una carpeta contenedora de
   la extracción y el directorio de datos de otra instalación.

Se trasladan todas las cuentas, partidas, objetivos, notas, conversaciones,
borradores y la clave de Riot. Al terminar se muestra el número de cuentas y
partidas importadas. La carpeta original se conserva y cualquier error permanece
visible sin cerrar la aplicación. Se valida el respaldo antes de detener los
servicios y se guarda una copia del estado de destino antes de trasladarlo. La nueva
instalación debe estar vacía para evitar sobrescribir datos existentes; si ya
has creado cuentas, utiliza la importación JSON de la web.

También puedes empezar desde cero: introduce tu Personal API Key de Riot en
**Datos y conexiones** y añade tus cuentas desde el menú inferior izquierdo.
El coach puede solicitar iniciar sesión con ChatGPT desde su propia pestaña.
La conexión se abre en la página oficial y vuelve a comprobarse automáticamente.
SoloQ Lab gestiona una sesión propia y permite desconectarla desde el chat.
Si la conexión falla, intenta recuperar los servicios internos sin cerrar la
ventana. **Reparar conexión** permite reintentarlo sin usar una terminal.

## Actualizar

En **Ayuda → Descargar una nueva versión**, o desde **Datos y conexiones**, abre
las releases de GitHub. Cierra SoloQ Lab, descarga el nuevo `.exe` y ejecuta el
instalador. No desinstales ni elimines carpetas de datos.

El instalador reconoce la aplicación existente. Los datos están fuera de la
carpeta del programa, en `%APPDATA%/SoloQ Lab/storage`. El arranque crea una copia
privada antes de aplicar las migraciones de una nueva versión y verifica las
migraciones ya aplicadas. Si una migración falla, se detiene el arranque y se
conservan el estado y su copia.

**Ayuda → Abrir carpeta de datos** permite acceder al historial almacenado,
configuración y copias automáticas. Son archivos privados: no los publiques ni
los añadas a Git. Las exportaciones por cuenta siguen disponibles en la interfaz.

El usuario final solo descarga el instalador. [Construcción y releases](releases.md).
