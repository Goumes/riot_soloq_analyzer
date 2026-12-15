# Apertura de los instaladores conservados en Windows

El [run privado 49606536690](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/49606536690) ejecutó el banco `a6bd479b06450a78d1ffdb7c1d86db248562d21a`, integrado en la [PR privada #4](https://github.com/Goumes/soloq-lab-private-releases/pull/4). Descargó las dos versiones del run de preparación `49027189448` y contrastó manifiesto y SHA-256 antes de instalar. Ambas versiones provienen del commit de producto `f585f0137d7bd63999c524dbe823f67bdc316800`.

Cada versión usó un runner nuevo de Windows Server 2025 x64 `10.0.26100`, WebView2 `158.0.4370.61`, Node `22.23.5` y 8.584.425.472 bytes de RAM. RC.1 usó AMD EPYC 7763 y RC.2 AMD EPYC 9V74. La primera apertura usó un directorio de datos vacío. Tras importar cinco partidas sintéticas, se midieron tres reaperturas del mismo perfil y tres recorridos de interfaz con viewport de 960 × 680. El informe confirmó cierre del iniciador y del puerto de WebView2 en las ocho sesiones.

La apertura se midió desde la solicitud de inicio del proceso hasta detectar la interfaz lista mediante CDP. Incluye la conexión de diagnóstico y el tiempo de detección. El dashboard se midió desde el origen temporal de la navegación. Para historial y filtro se midió desde el evento hasta el cuadro que confirmó el resultado esperado.

| Medición | Presupuesto | RC.1, muestras en ms | RC.2, muestras en ms |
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
