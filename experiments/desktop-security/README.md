# Aislamiento del Worker compilado en modo alojado

Este ensayo compila una revisión de Git en un directorio descartable y ejecuta el Worker de producción y sus recursos estáticos con Miniflare. Usa D1 en memoria, las migraciones vigentes y dos identidades sintéticas. La configuración de acceso exige HTTPS, emisor y audiencia. Miniflare entrega la URL HTTPS sintética al Worker, y la obtención de llaves se resuelve en memoria con una JWKS efímera. Una respuesta 403 sintética de Riot contiene un marcador privado y la clave de prueba para comprobar su exclusión de la respuesta y los registros. El verificador rechaza cualquier otra salida de red.

```bash
npm --prefix web ci
bash experiments/desktop-security/run.sh HEAD
```

El informe JSON identifica la revisión y las rutas comprobadas. Las verificaciones cubren acceso al HTML y a la API sin una identidad admisible, validación de origen en escrituras, selección y uso de perfiles, partidas con el mismo identificador en cuentas distintas, conversaciones, exportación, cabeceras de caché y minimización de errores y logs. La prueba fuerza un fallo D1 al final para comprobar la respuesta genérica y el registro sin el error interno. Ningún token, secreto de prueba, identificador personalizado o dato de partida aparece en el informe.

La ejecución sobre `5cf05c7` pasó en 22 patrones de ruta y 87 respuestas HTTP con `no-store`. El Worker validó la JWKS sintética y el ensayo no contactó con servicios externos. [Informe verificado](evidence/5cf05c7-worker.json)

El ensayo acredita los controles de aplicación en modo alojado. La emisión y registro de identidades en el proveedor alojado, el encaminamiento y la configuración de caché del proveedor requieren el ensayo alojado autorizado de OpenSpec.
