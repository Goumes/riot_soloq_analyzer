# Design

## Context

Un perfil puede crecer con varias importaciones y superar los límites de un documento. La protección de la trayectoria de entrenamiento exige un respaldo restaurable para ese perfil.

## Goals / Non-Goals

El primer destino es el almacén local de Windows elegido en `integrate-tauri-desktop`. El Worker con D1 emulado conserva valor como entorno de regresión de su adaptador. Las cuotas alojadas se verifican al retomar ese producto.

## Decisions

La exportación y restauración v3 siguen disponibles con sus límites medidos. SQLite ofrece además una copia `.soloq-backup` de versión 4. La primera línea UTF-8 contiene el manifiesto con plataforma y PUUID, secciones ordenadas, longitud en bytes y SHA-256 de cada segmento. Las líneas siguientes contienen los segmentos en ese orden. Cada sección usa los mismos validadores de dominio que v3. La copia requiere las partidas, objetivos y eventos a los que referencian sus registros. El identificador local del perfil, las sesiones del proveedor de chat y los contadores de caché quedan fuera de la copia.

El prototipo comprueba hasta 256 MiB por archivo, 1024 segmentos y 128 KiB de manifiesto. Cada segmento ocupa hasta 4 MiB y admite hasta 250 partidas y 5000 sentencias estimadas de restauración. Los metadatos de perfil y cada conversación son unidades de un segmento. Si una unidad sobrepasa el límite, se rechaza la exportación con un error. SQLite comprueba los bytes antes de cargar los metadatos, el rango, cada página de partidas, notas o sesiones y cada conversación. El rango combina las observaciones vigentes con el formato legado dentro de un único presupuesto de lectura de 4 MiB. El presupuesto de una conversación incluye instantáneas y fuentes de herramientas. La verificación de este recorrido y su alcance constan en la [evidencia Windows](evidence/v4-roundtrip.md).

La transferencia guarda segmentos verificados en almacenamiento temporal privado. Tras un corte de conexión, la instalación conserva un punto de reanudación identificado por perfil local y huella del manifiesto. Seleccionar de nuevo el mismo archivo reenvía el manifiesto y solo los segmentos pendientes. Un nuevo inicio desde cero para el mismo archivo reemplaza el punto anterior. El reinicio del servicio limpia el espacio temporal y permite empezar de nuevo. Solo se permite una operación de copia segmentada simultánea por instalación.

Tras comprobar la transferencia, la restauración aplica cada sección en una conexión SQLite dedicada y publica toda la operación con un solo commit. Las lecturas ordinarias conservan la versión anterior hasta el commit. Un rechazo de relaciones o una interrupción del proceso deja la versión anterior disponible. Las conversaciones en curso pasan a interrumpidas al preparar la copia. Las instantáneas existentes se conservan cuando identifican el mismo hilo y turno, y se rechazan las colisiones con otro turno.

## Risks / Trade-offs

Conservar los metadatos de procedencia que forman parte de las instantáneas. Regenerar la caché y dejar fuera sus contadores locales. [Límite de intercambio](../2026-12-06-version-analysis-provenance/design.md#decisions). Medir crecimiento y retención de bloques vivos y obsoletos; retirar bloques solo tras verificar todas las referencias y el respaldo.
