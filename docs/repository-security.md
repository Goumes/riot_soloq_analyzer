# Git y datos privados

El repositorio está en la raíz del proyecto. La rama de trabajo es `develop` y
se conserva el commit inicial de `main`. El repositorio anidado se retiró tras
recuperar su historial. Los clones de GitHub usan `origin` para el repositorio remoto.

## Exclusiones

`.gitignore` excluye configuración privada (`.env*`, `.dev.vars*`), credenciales de
cuentas y herramientas, claves privadas, bases de datos, diarios del coach,
estado de Wrangler, repeticiones, VOD, exportaciones y copias de seguridad.
También excluye dependencias, binarios de herramientas, cachés, compilaciones,
informes de pruebas y ajustes personales del editor. Guarda futuras exportaciones
y copias en `exports/` o `backups/`.

Las migraciones SQL, sus metadatos, los archivos de bloqueo de dependencias y los
fixtures sintéticos sí se versionan. Las plantillas `.env.example` y
`.dev.vars.example` solo deben contener variables vacías, comentarios y direcciones
locales. `.dockerignore` aplica las mismas exclusiones al contexto de construcción;
las plantillas tampoco se envían a Docker. Los paquetes npm son privados.

## Protección de commits y pushes

Con Python 3.12, ejecuta la preparación de las protecciones después de clonar.
El escáner es necesario para `npm test` y para los hooks locales:

```bash
npm run repo:setup
npm run repo:check
```

El instalador descarga Gitleaks desde su publicación oficial, con versión y SHA-256
fijadas en `scripts/gitleaks-release.json`. Comprueba la huella antes de extraer o
ejecutar el binario, que se guarda en `.tools/`, fuera del control de versiones.
No cambia tu identidad, remotos ni hooks personalizados existentes.

El hook `pre-commit` revisa una copia temporal del índice completo: comprueba
exclusiones incluso para archivos añadidos con `git add -f`, rechaza repositorios
anidados, enlaces, conflictos y archivos de más de 5 MB, y analiza secretos con
las reglas de Gitleaks y reglas específicas para Riot y el puente del coach.
La revisión usa el contenido preparado para el commit, aunque haya cambios sin
añadir en el archivo de trabajo. No imprime valores secretos ni conserva informes.
Una única excepción inline identifica el token sintético de la prueba de transporte
de Riot; no se excluyen carpetas de pruebas ni todos sus tokens del análisis.

El hook `pre-push` y `npm run repo:check` añaden el análisis de todas las ramas del
historial, por lo que borrar una credencial del último archivo no oculta una fuga
anterior. Si falta el escáner o falla el análisis, la operación se detiene.

Los hooks son locales y deben activarse en cada clon. La detección automática no
sustituye revisar lo que se versiona: un JSON con información personal puede no
contener patrones de credenciales. Una credencial que haya llegado a publicarse
debe revocarse o rotarse; eliminar el archivo no la invalida.

## Verificación

`npm run test:repository` usa repositorios y remotos locales temporales con datos
sintéticos. Comprueba las exclusiones, `git add -f`, secretos preparados para un
commit, redacción de resultados, protección del push ante secretos históricos y
rechazo de repositorios anidados. No contacta con un servidor Git remoto.

Referencia: [Gitleaks](https://github.com/gitleaks/gitleaks).
