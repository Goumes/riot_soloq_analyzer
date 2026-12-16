# Apertura de los instaladores conservados en Windows

El [run privado 49606536690](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49606536690) ejecutó el banco `a6bd479b06450a78d1ffdb7c1d86db248562d21a`, integrado en la [PR privada #4](https://github.com/Goumes/soloq-lab-private-releases/pull/4). Descargó las dos versiones del run de preparación `49027189448` y contrastó manifiesto y SHA-256 antes de instalar. Ambas versiones provienen del commit de producto `f585f0137d7bd63999c524dbe823f67bdc316800`.

Cada versión usó un runner nuevo de Windows Server 2025 x64 `10.0.26100`, WebView2 `158.0.4370.61`, Node `22.23.5` y 8.584.425.472 bytes de RAM. RC.1 usó AMD EPYC 7763 y RC.2 AMD EPYC 9V74. La primera apertura usó un directorio de datos vacío. Tras importar cinco partidas sintéticas, se midieron tres reaperturas del mismo perfil y tres recorridos de interfaz con viewport de 960 × 680. El informe confirmó cierre del iniciador y del puerto de WebView2 en las ocho sesiones.

La apertura se midió desde la solicitud de inicio del proceso hasta detectar la interfaz lista mediante CDP. Incluye la conexión de diagnóstico y el tiempo de detección. El dashboard se midió desde el origen temporal de la navegación. Para historial y filtro se midió desde el evento hasta el cuadro que confirmó el resultado esperado.

| Medición | Presupuesto anterior | RC.1, muestras en ms | RC.2, muestras en ms |
| --- | ---: | --- | --- |
| Primera apertura tras instalar | <2.000 ms | 4.568,9 | 3.195,2 |
| Reapertura | <1.000 ms | 1.982,6 · 1.861,5 · 1.905,2 | 1.475,1 · 2.366,3 · 1.517,6 |
| Dashboard | <500 ms | 226,4 · 247,0 · 245,1 | 279,9 · 214,4 · 237,1 |
| Historial | <100 ms | 46,8 · 50,8 · 59,7 | 85,9 · 46,2 · 34,5 |
| Filtro | <100 ms | 19,9 · 19,9 · 46,6 | 23,0 · 25,3 · 47,0 |

Todas las aperturas observadas superan sus objetivos en CI. Dashboard, historial y filtros cumplieron sus presupuestos con la muestra sintética. El [primer run 49606010812](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49606010812) en `8f81928` dio el mismo dictamen. La medición personal de arranque en frío de RC.2 fue una estimación manual y se conserva por separado en [las tareas de entrega](../tasks.md). La cuenta estándar, la fluidez y el rendimiento de interfaz en el equipo de destino requieren su propia evidencia.

| Informe | SHA-256 del instalador | SHA-256 del JSON del informe |
| --- | --- | --- |
| [RC.1](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49606536690/artifacts/16912600624) | `95ea16bdc99ac73c46dc13d6939edf2d63db40ce643ebb2ae161d73caf9b35de` | `282db68d431d8edcb0b2262fc1f87478a48939b6e19c6840f6921f80e4e036ea` |
| [RC.2](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49606536690/artifacts/16911372964) | `9f675c8d21f050e31f4c81cd359c01d0d055829e875d8e286ab02e6d975a6ae2` | `98f899299d3f3a669872d7932f5adc9b4eecbda25e57c8958efb021d99e6bb3f` |

## Compilación con arranque del Coach en paralelo

El [run privado 49611165125](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49611165125) midió la compilación diagnóstica `2.0.0-rc.3` del commit de producto `50c4e93f9d559f07f41e3f2cfc579e6cdd237bdc`. El banco de la [PR privada #6](https://github.com/Goumes/soloq-lab-private-releases/pull/6) se revisó en `bbebc48f74ca4cd97ef6facce7f0db9a8247f9b0` y se integró en `226e29c6e1c3e785c2c9aadddec33d114b9828bf`. Usó el mismo guion y WebView2 `158.0.4370.61` en Windows Server 2025 x64 `10.0.26100`, AMD EPYC 9V45, 8.584.425.472 bytes de RAM, Node `22.23.5` y Python `3.12.10`. El informe confirmó el cierre de las cuatro sesiones.

| Medición | Presupuesto revisado | Muestras en ms |
| --- | ---: | --- |
| Primera apertura tras instalar | <3.000 ms | 2.823,8 |
| Reapertura | <1.500 ms | 1.073,2 · 1.199,0 · 1.304,2 |
| Dashboard | <500 ms | 195,6 · 214,0 · 176,7 |
| Historial | <100 ms | 30,3 · 33,8 · 34,2 |
| Filtro | <100 ms | 18,8 · 26,1 · 16,3 |

Las aperturas fueron más rápidas que las observadas con RC.1 y RC.2 en runners distintos. La primera apertura y las tres reaperturas cumplen los presupuestos revisados del ADR 0003. RC.1 superó ambos límites revisados y RC.2 también registró muestras por encima de ambos. El método mide la latencia hasta la interfaz lista, incluida la detección por CDP. Las muestras de interfaz quedaron dentro de sus presupuestos.

El [artefacto privado 16913293550](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49611165125/artifacts/16913293550) conserva el informe y el manifiesto. Se verificó la huella del archivo descargado y la correspondencia de versión, commit, run y SHA-256 del instalador en ambos JSON. Los resultados corresponden a una compilación de diagnóstico sin tag de entrega.

| Archivo | SHA-256 |
| --- | --- |
| Instalador de diagnóstico | `b359b21ccd9619535300e8e6f6be4d49df0bbda82fc045b33fd5b42f54837195` |
| ZIP descargado | `043d8bf03ee13b45775b2e2f5e63906c904d9984e178a8ff558366bf1a5fe82b` |
| `installed-performance.json` | `1c161db786ff63f344d68743c545f6be816a816b9459552e42e3a8bd98a425eb` |
| `staged/manifest.json` | `f5fd6968875b906d5ae24238cf0cb6a33c97420c1b8a2b5813b87c1b13a8fb2f` |

## Instalación silenciosa de RC.1 con cuenta estándar

El [run privado 49611406290](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49611406290) verificó el manifiesto y la huella de RC.1 preparada en `49027189448` e instaló esos bytes en modo silencioso desde una cuenta local estándar sintética en Windows Server 2025 x64 `10.0.26100.0`. La instalación terminó correctamente y dejó el ejecutable esperado. El instalador tenía estado `NotSigned` y SHA-256 `95ea16bdc99ac73c46dc13d6939edf2d63db40ce643ebb2ae161d73caf9b35de`. La [PR privada #5](https://github.com/Goumes/soloq-lab-private-releases/pull/5) se revisó en `1eec32fd35ff70d5a9dc1844bab378dc2e56b487` y se integró en `39b6e95bee27f65830b9c5aac8e938f2464533bb`.

El [artefacto privado 16913202681](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49611406290/artifacts/16913202681) declara `installation: passed`, `standardAccount: true` e `interactive: false`. El responsable confirmó el resultado de principio a fin del recorrido interactivo en su Windows personal con cuenta administradora. Decidió usar ese equipo como referencia para los demás equipos del grupo. La instalación silenciosa en CI aporta la comprobación específica de cuenta estándar.

| Archivo | SHA-256 |
| --- | --- |
| ZIP descargado | `607317168ac348732dba61afb81e48705f6440b87ca12a19c8f33cc8e74a34e3` |
| `standard-install.json` | `fbb6f7d8558e3c42dd788ba8cc30a429ab48793cd9ef5501c48ef9483992e028` |
