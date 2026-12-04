## 1. Perfil y trazabilidad del rango

- [x] 1.1 Compartir la vista de rango y aislar los datos y acciones del perfil sintético. Verificar los dos tramos, 0 LP, las partidas por intervalo y el hueco mediante pruebas de dominio y de la vista compilada.

## 2. Windows y entrega

- [x] 2.1 Compilar el host nativo Windows x64, ejecutar el binario de producción y verificar la vista en el WebView.
- [x] 2.2 Verificar invalidación de caché Rust por dependencias, toolchain y configuración, y registrar una restauración en una segunda ejecución.
- [x] 2.3 Revisar el cambio de forma independiente, publicar el artefacto con SHA y caducidad y documentar tres pasos de validación manual. Detenerse en el punto de control.


La primera ejecución [47366895706](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47366895706), de `ad13e8f`, compiló Rust en 8 min 51 s y agotó la espera de CDP antes de comprobar la vista. Los checks web, Python y OpenSpec del mismo commit pasaron. El siguiente candidato debe acreditar el arranque en el runtime del runner y la entrega.

El candidato `195f33d` arrancó y completó las aserciones en WebView2 Evergreen 158.0.4370.45. El run [47415138555](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47415138555) compiló en frío en 8 min 52 s y subió el ZIP.

La segunda ejecución del mismo candidato, en el mismo run, restauró 386.191.960 B de caché Rust en unos 17 s y compiló en 1 min 25 s. Se comprobó la composición de la clave en el código de la acción fijada y en la salida del runner. Se repitió el arranque en WebView2 y las aserciones del gráfico.

- [ZIP Windows x64](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47415138555/artifacts/15885339048). GitHub informa caducidad el 18 de diciembre de 2026 a las 20:21 UTC.
- Commit `195f33d214685d41d0e3da52fd918c964efd6e39`. SHA-256 del ejecutable `884fa82a6c38ce0efe305ef43ffc54080338bf2f1df89f4e928593929bac98ba`. Se descargó el ZIP y se comprobó su digest, el manifiesto, el hash del binario y la cabecera PE x64.
- La [prueba de tres pasos](../../../../desktop-preview/README.md) permite comprobar el arranque con Internet desconectado en un Windows de usuario. CI usó un runner Windows y restringió las solicitudes de aplicación al paquete local.
- [PR y revisión independiente](https://github.com/Goumes/riot_soloq_analyzer/pull/1).
