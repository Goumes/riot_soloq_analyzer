## 1. Perfil y trazabilidad del rango

- [x] 1.1 Compartir la vista de rango y aislar los datos y acciones del perfil sintético. Verificar los dos tramos, 0 LP, las partidas por intervalo y el hueco mediante pruebas de dominio y de la vista compilada.

## 2. Windows y entrega

- [ ] 2.1 Compilar el host nativo Windows x64, ejecutar el binario de producción y verificar la vista en el WebView.
- [ ] 2.2 Verificar invalidación de caché Rust por dependencias, toolchain y configuración, y registrar una restauración en una segunda ejecución.
- [ ] 2.3 Revisar el cambio de forma independiente, publicar el artefacto con SHA y caducidad y documentar tres pasos de validación manual. Detenerse en el punto de control.


La primera ejecución [47366895706](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/47366895706), de `ad13e8f`, compiló Rust en 8 min 51 s y agotó la espera de CDP antes de comprobar la vista. Los checks web, Python y OpenSpec del mismo commit pasaron. El siguiente candidato debe acreditar el arranque en el runtime del runner y la entrega.
