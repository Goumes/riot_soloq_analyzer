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

## Instalador etiquetado RC.3

El [run 49758994392](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49758994392) conservó los instaladores de ensayo del commit `9aa36953013266379da58dbcdc1cc17632468531`. El [reintento 49761658569](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49761658569) comprobó los manifiestos y reutilizó los dos artefactos originales sin generar otros.

| Instalador | Artefacto | SHA-256 del instalador |
| --- | --- | --- |
| RC.3 | [16980829257](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49758994392/artifacts/16980829257) | `35b0d5dc11d2372c65a90a76007883056cc07e2b10401a3088a666e417d531a1` |
| RC.4 de actualización | [16981227503](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49758994392/artifacts/16981227503) | `00cebcde536cd5fb5d82be5b3b96dbb448e00592168ae580f1495d3b95d7435b` |

Los tres jobs del [run 49761631249](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49761631249) pasaron sobre esos archivos. Windows Server 2025 x64 `10.0.26100.0` permitió la instalación silenciosa de RC.3 con una cuenta estándar sintética y registró `NotSigned`. El ensayo de recuperación interrumpió RC.4 cuando ya había escrito el ejecutable de reemplazo, reinstaló RC.3 y abrió el mismo perfil. Después instaló RC.4 normalmente y confirmó la versión registrada y el marcador SQLite del perfil en cada reapertura.

El runner de rendimiento usó AMD EPYC 7763, 8.584.425.472 bytes de RAM, WebView2 `158.0.4370.61` y el mismo guion de las RC previas. Cerró las cuatro sesiones. La primera apertura y las tres reaperturas superaron sus presupuestos. Todas las muestras de dashboard, historial y filtros cumplieron.

| Medición | Presupuesto | Muestras en ms |
| --- | ---: | --- |
| Primera apertura tras instalar | <3.000 ms | 6.725,7 |
| Reapertura | <1.500 ms | 1.698,1 · 1.685,9 · 1.734,3 |
| Dashboard | <500 ms | 226,1 · 244,5 · 234,7 |
| Historial | <100 ms | 47,3 · 41,2 · 66,8 |
| Filtro | <100 ms | 25,4 · 17,0 · 21,7 |

Los ZIP de informes descargados coincidieron con las huellas publicadas por GitHub. Los manifiestos de RC.3 coincidieron entre los tres informes y el de RC.4 coincidió con la preparación.

| Informe | Artefacto | SHA-256 del JSON principal |
| --- | --- | --- |
| Cuenta estándar | [16981238332](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49761631249/artifacts/16981238332) | `8c61aaac75f051094bf7a13f5ca715c203ed9c3e7ce4e9101b933ff752eada00` |
| Actualización y recuperación | [16981386363](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49761631249/artifacts/16981386363) | `e5325a16246bcccdf7b7960bbd5a2d94148acd6f59ec0ce119497f4bf74c9f91` |
| Rendimiento | [16979479769](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49761631249/artifacts/16979479769) | `d7c0cecd9512f569564d72a063d80c5419f6d853a2aaa496b300f9ebe5da657f` |

La [repetición 49762114497](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49762114497) verificó el mismo manifiesto y SHA-256. Los tres jobs volvieron a pasar. El banco de rendimiento usó un AMD EPYC 9V45, la misma compilación de Windows Server 2025 x64 y WebView2 `158.0.4370.61`. Cerró las cuatro sesiones. La primera apertura superó el presupuesto por 301,4 ms. Las tres reaperturas y todas las muestras de interfaz quedaron dentro de sus presupuestos.

| Medición | Presupuesto | Muestras en ms |
| --- | ---: | --- |
| Primera apertura tras instalar | <3.000 ms | 3.301,4 |
| Reapertura | <1.500 ms | 1.110,3 · 1.022,8 · 1.057,7 |
| Dashboard | <500 ms | 290,7 · 225,6 · 168,7 |
| Historial | <100 ms | 52,3 · 41,4 · 32,1 |
| Filtro | <100 ms | 43,2 · 16,1 · 29,0 |

El [informe de la repetición](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49762114497/artifacts/16981268319) tiene SHA-256 `2c01afe9c05abd9d274b11a75790f3c8dcbc1c7e773888ef4fbd982e23b0d221` para el JSON y `5493c011ff6429479c4a03c255f7191ad01e36176c83c57d6534ff3ee1082ee0` para el ZIP comprobado.

En el Windows personal de destino, el responsable informó que RC.3 se instaló sin avisos y que pudo consultar toda la aplicación con normalidad. Comunicó reaperturas de aproximadamente 1,5 s cada una, una estimación en torno al límite del ADR. El responsable describió la primera apertura como algo más lenta que la reapertura, sin cronometrarla, y dio por correcto el ensayo en su equipo. La decisión de aceptación corresponde a RC.3 como candidato de prueba. Los presupuestos de entrega se conservan.
