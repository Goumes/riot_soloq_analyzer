# Restauración segmentada de 1501 partidas

El [ensayo 48957835427](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/48957835427) ejecutó el servicio de escritorio con SQLite en Windows Server 2025 x64 (10.0.26100, Node v22.23.5). El SHA de combinación de GitHub fue `57e67c6e324ef6cc1012af50e839afe4f38d8142` y el código candidato corresponde a `53f3cf4662b84dd41b908b55e19af17ff6ffbb19`. La réplica WSL2 x64 (6.18.58.1-microsoft-standard-WSL2, Node v22.23.4) ejecutó el mismo código candidato. [Informe sintético Windows](v4-roundtrip-windows-x64.json).

Las dos ejecuciones restauraron 1501 partidas, cronologías, notas ligadas a eventos y objetivos, sesiones, rango con 0 LP, preferencias, un mensaje de chat y su instantánea. La copia de 11834177 bytes produjo la misma huella al volver a exportarla en ambos entornos, `ef8695b60c50aea8d57175bd0d0baff20983ef1225c5e46cbc136c0caf51b526`. Los datos de sesión del proveedor quedaron fuera y el chat en curso se restauró como interrumpido.

| Escenario Windows | HTTP | Bytes entrada | Bytes salida | SQL preparadas | Lotes / sentencias | Tiempo (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Exportar las 1501 partidas como v3 | 413 | 0 | 77 | 4 | 0 / 0 | 18 |
| Exportar copia segmentada | 200 | 0 | 11834177 | 1530 | 8 / 1502 | 679 |
| Segunda transferencia simultánea | 409 | 2 | 49 | 3 | 0 / 0 | 6 |
| Restaurar una copia truncada | 400 | 11834173 | 49 | 3 | 0 / 0 | 134 |
| Restaurar con segmento alterado | 400 | 11834177 | 60 | 3 | 0 / 0 | 46 |
| Restaurar en otro perfil | 400 | 11834177 | 45 | 2 | 0 / 0 | 45 |
| Restaurar con una relación inválida al final | 400 | 11834189 | 75 | 3137 | 12 / 3065 | 1501 |
| Reanudar tras recibir dos segmentos | 200 | 9839449 | 42 | 3154 | 13 / 3075 | 2214 |
| Repetir la restauración completa | 200 | 11834177 | 42 | 3162 | 15 / 3074 | 4469 |
| Reexportar el perfil recuperado | 200 | 0 | 11834177 | 1530 | 8 / 1502 | 630 |

Cada fila mide una llamada HTTP. El escenario de interrupción corta un socket después de que se guarden dos archivos completos y consulta el punto de reanudación. La copia parcial permaneció en estado temporal y otro perfil no pudo consultar ese avance. El fallo semántico al final ejecutó lotes dentro de la transacción y terminó con cero partidas y cero notas nuevas en el destino. Un reenvío completo posterior importó cero partidas nuevas. El ensayo Windows también repitió los límites v3 y verificó que una lectura ordinaria solo ve el estado publicado.

El pico de RSS fue 355 MiB en Windows y 463 MiB en WSL2. Incluye las pruebas del servicio Node y su cliente de loopback durante todo el escenario, que retiene copias del fixture para verificar huellas y corrupción. El recorrido de descarga y restauración en la pantalla Datos se comprobó por separado en Chromium sobre SQLite. La medición del instalador Windows con WebView2 y datos reales sigue el hito de escritorio.

La copia segmentada aplica 256 MiB totales, 1024 segmentos y 128 KiB de manifiesto. Cada segmento se limita a 4 MiB, 250 partidas y 5000 sentencias. Los 4 MiB también se aplican a los metadatos de perfil, al presupuesto de lectura del rango incluidas observaciones legadas y al conjunto de cada conversación. El ensayo acredita la combinación concreta de 1501 partidas y 11.29 MiB. Los límites de formato se comprobaron con fixtures dirigidos y cada copia real depende del peso de sus registros.
