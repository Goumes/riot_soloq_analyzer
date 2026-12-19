# Ensayo de entrega Windows · 2.3

## Procedencia

El [ensayo 50477633807](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50477633807) usa dos máquinas independientes de GitHub, Windows 2025 x64. El [workflow de prueba](https://github.com/Goumes/riot_soloq_analyzer/blob/e100de2c4892c746b026d5f96495d08861812086/.github/workflows/rehearsal.yml) fija el código del candidato en `0e5aed0a76dd7a92d541ce87d2e17764ac684b5e` y la referencia en `90cda8fa606a18988cc92954b82a5b464b2353b8`. El [guion de instalación](https://github.com/Goumes/riot_soloq_analyzer/blob/e100de2c4892c746b026d5f96495d08861812086/rehearsal.ps1) se ejecuta en una rama aislada. Ambos trabajos construyen primero el candidato sin restaurar cachés de compilación y comprueban que no existe desktop/target. Node 22.23.5, Python 3.12.10, Rust 1.100.1 y Tauri CLI 2.13.0.

La versión interna 2.0.0-rc.7 y la reconstrucción de 2.0.0-rc.6 usan la misma dirección sintética de Riot. Los instaladores se quedan en los runners desechables. No se crea un tag ni se publica una versión. El [acta de RC.6](../../archive/2026-12-18-streamline-desktop-delivery/tasks.md#4-publicar-por-hitos) identifica el instalador privado original. Su excepción de interrupción, su configuración de grupo y la aceptación del responsable se limitan a ese paquete.

## Comparación

El verificador del repositorio leyó de nuevo el instalador de cada runner después de crear su manifiesto. Se verificaron también los SHA-256 de los ZIP de informes devueltos por GitHub. Cada ZIP conserva manifest.json e inventory.txt durante 14 días.

| Ensayo | Informe | SHA-256 del ZIP de evidencia |
|---|---|---|
| [Normal](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50477633807/job/155752488387) | [inventory-normal](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50477633807/artifacts/17305364527) | `edccd8ff75e88a1ba5239f33d0414ac242f9a55e1da18984aca26517b92c8320` |
| [Interrupción](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50477633807/job/155752488129) | [inventory-interrupt](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50477633807/artifacts/17306410022) | `8b650f149ca446dfed6dacaaa9c0d5019a05daa8a62319a8b2acf2c524a5449f` |

[Huellas de instaladores, inventarios y diferencias](windows-builds.json). Para repetir la comparación con ambos ZIP extraídos en carpetas homónimas, ejecutar desde esta carpeta con Node 22.23.4:

```sh
node compare-installers.mjs 50477633807 inventory-normal inventory-interrupt
```

**Las compilaciones difieren byte a byte.** El ejecutable de escritorio y el árbol runtime suman 688.087.282 bytes por compilación. Coinciden rutas y tamaños de los 2.986 archivos. Coinciden 2.878 huellas, incluidos los 42 archivos web. Cambian el host Tauri, 99 de 273 archivos .pyc, cuatro lanzadores de Python y cuatro registros RECORD. Un segundo recuento en Python confirmó las categorías y los tamaños. El inventario permite localizar diferencias, pero no atribuirlas a fechas o rutas de compilación ni garantizar equivalencia de los ejecutables. El desempaquetado no cubre los metadatos internos del contenedor NSIS.

## Alcance de la recuperación

Cada trabajo instala la referencia en una carpeta temporal, abre WebView2, verifica la salud del puente en loopback, cierra la aplicación e inserta un marcador SQLite. El trabajo normal aplica el instalador nuevo. El segundo intenta terminar el proceso de actualización durante una escritura parcial de node.exe y repetir la instalación. El criterio exige cotejar el host y los archivos del runtime con el paquete, reabrir WebView2 y el puente, comprobar el marcador y obtener `ok` de `PRAGMA integrity_check`. Este ensayo con marcador sintético se complementa con las [pruebas de copia y migración](comparison.md). Los datos reales de jugadores quedan fuera.

- **Actualización normal verificada.** Windows 10.0.26100.0, imagen 20261213.340.1. La referencia reconstruida tenía SHA-256 `37caebad10a9094e00af89d637d7a55c2baf23d53f2530ae399427473dbfbae0`. El instalador nuevo de 240.314.127 bytes corresponde a `normal.installer`. Se cotejaron el ejecutable y 2.985 archivos del runtime. El arranque, el cierre, el marcador y la integridad pasaron.
- **Recuperación verificada con una interrupción.** Misma imagen y sistema. La referencia reconstruida tenía SHA-256 `9a4ff28f0b55ac7ab236d89667bbc755d00fc1024aac97eac7ff8fe38bf67563`. El instalador de 240.314.065 bytes corresponde a `interrupt.installer`. El ensayo detectó 8.568.832 de 87.077.704 bytes escritos en node.exe y terminó el árbol del proceso instalador. Al ejecutar de nuevo el mismo paquete se verificaron los 2.986 archivos, WebView2, el puente, el marcador y la integridad de la base.

## Dictamen del ensayo

Los dos recorridos funcionaron en la imagen probada. Las huellas de los dos instaladores difieren. Solo se ensayó un punto de interrupción, con reinstalación del mismo paquete y perfil sintético. Se verificaron los archivos esperados sin inventariar posibles archivos sobrantes. La instalación inicial en limpio fue la de la referencia. Para el candidato se ejercitó la instalación sobre esa referencia. Quedan fuera un corte de energía, la reversión de versión, la firma y la autorización del canal privado. Cualquier distribución requiere verificar los bytes del paquete elegido y los presupuestos del hito. La corrección posterior de contraste y los ZIP portátiles se evalúan por separado.

## Dependencias efectivas

En los dos inventarios coinciden las rutas de METADATA de Python y sus huellas. Las seis dependencias externas coinciden con la [columna RC.6 del inventario de 2.2](comparison.md). Se encontraron requests 2.34.2, python-dotenv 1.2.4, certifi 2026.11.20, charset-normalizer 3.5.3, idna 3.22 y urllib3 2.8.1. El paquete propio figura como soloq_lab 0.2.0. Las siete distribuciones incluyen un archivo de licencia y requests incluye NOTICE. Las diferencias respecto al entorno local observadas en 2.2 no aparecen entre las dos instalaciones de dependencias de Windows. La resolución se hizo en el momento de compilar y podría variar en otra fecha. La presencia de avisos no acredita el cumplimiento de todas las licencias.

## Instalación inicial del código candidato

El [ensayo estándar 50479070904](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50479070904/job/155756998150) ejecutó además una instalación en limpio del mismo SHA `0e5aed0` en Windows 2025 x64. La [configuración de prueba](../../../../.github/workflows/windows-installer.yml) fija la versión interna 2.0.0-rc.1 y permite caché de Rust. Es un tercer paquete, excluido del par de compilaciones limpias y distinto de la antigua RC.1 distribuida. [Manifiesto](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50479070904/artifacts/17306640815) y log identifican el SHA-256 `58e659ad0054fa45f63d85d59e09a13b2cd79fd68de34a0c26a8e2f30454826e`. El runner verificó sus bytes, instaló en una ruta nueva, abrió y cerró WebView2 y el puente dos veces y leyó el marcador conservado. Este recorrido complementa las dos actualizaciones. Cada resultado se atribuye únicamente al paquete indicado.
