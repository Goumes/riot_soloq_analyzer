# Ensayo local de dashboard, puente y vídeo

El ensayo abre la compilación de producción de la web y la sirve con un Worker local. El puente Python usa el proveedor sintético de sus pruebas. Los dos procesos escuchan en loopback, en los puertos 5186 y 8876. El manifiesto de Git fija el código que se compila y deja fuera la configuración privada y el trabajo sin commit. Cada ejecución crea y elimina su propia base, estado del puente, token sintético y perfil de navegador.

En Linux o WSL2 se necesita Node 22.20 o posterior, Python 3.12 con las dependencias del puente y Chromium de Playwright. Desde la raíz del repositorio:

```bash
npm --prefix web ci
npm --prefix web exec playwright install --with-deps chromium
python3.12 -m pip install .
bash experiments/desktop-web/run.sh f004b5f > "${TMPDIR:-/tmp}/soloq-desktop-web-result.json"
```

El primer argumento selecciona el commit que se compila. Su valor predeterminado es `HEAD`. La revisión debe admitir las dependencias instaladas en `web/node_modules` y la fixture sintética de pruebas.

Con `SOLOQ_DESKTOP_WEB_CONCURRENT=1`, el proveedor de prueba envía dos callbacks de finalización idénticos mediante una barrera y exige que sus intervalos de solicitud se solapen. El verificador exige dos respuestas aceptadas, una sola inferencia y un par de mensajes con los mismos identificadores del turno y su reintento. El streaming normal sigue activo durante el ensayo. [Evidencia concurrente](evidence/f004b5f-wsl2-concurrent.json)

Con `SOLOQ_DESKTOP_WEB_CONCURRENT=hold-terminal`, el puente experimental retiene el evento terminal y el resultado de reconciliación mientras los dos callbacks solapados completan el turno. El guion lee el mensaje ya persistido antes de liberar el evento terminal. Comprueba que se conserva íntegro, incluida su referencia de contexto, en el stream, el reintento y la lectura posterior.

```bash
SOLOQ_DESKTOP_WEB_CONCURRENT=hold-terminal bash experiments/desktop-web/run.sh f004b5f
```

En el ensayo de WSL2 se aceptaron los dos envíos solapados, con una inferencia, dos mensajes y cero lecturas de reconciliación antes de la liberación. El stream original, el reintento y el estado leído después conservaron el mensaje y snapshot terminales. [Evidencia con el evento terminal retenido](evidence/f004b5f-wsl2-callback-first.json)

- **Dashboard.** Importa cinco partidas de la fixture de paridad de Riot y usa Chromium sin interfaz en 1440 × 1000. Descarta una navegación y mide 30 contextos de navegador nuevos en el mismo proceso. Bloquea peticiones externas. La medida empieza en el origen temporal de la navegación y acaba en un callback de animación tras detectar las estadísticas visibles. El informe conserva las muestras en milisegundos y los percentiles por rango más próximo.
- **Coach.** Abre una conversación contra la API del Worker y transmite un turno por el puente Python real en loopback. El proveedor de prueba genera la respuesta. Repite la solicitud y el callback de finalización. Comprueba una inferencia, dos entregas de callback aceptadas, dos mensajes persistidos y la exportación de las cinco partidas con la respuesta.
- **Vídeo.** Genera un WebM en Chromium, activa el modo offline y usa la entrada de archivo de la ficha. Comprueba reproducción desde un blob, búsqueda temporal y conservación del vídeo tras una selección vacía.

La muestra inicial de WSL2 registró 211, 227 y 234 ms en p50, p95 y p99 para el dashboard. La repetición con el guion de este directorio dio 197, 239 y 248 ms. [Muestras iniciales](evidence/f004b5f-wsl2.json) · [Repetición](evidence/f004b5f-wsl2-repeat.json)

El ensayo cubre una variante íntegramente local y una ruta de vídeo en Chromium. Quedan la autenticación alojada, el diálogo nativo de selección, la reproducción en los otros motores, las mediciones del compositor y el impacto durante una partida.
