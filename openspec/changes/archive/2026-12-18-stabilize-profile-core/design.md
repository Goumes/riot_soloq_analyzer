# Design

## Context

En `b766d85`, `api.ts` dirige la importación a `Repository.importDocument`. El alta publica un lote y la actualización de perfiles existentes comprueba la revisión de ingesta. `local-profile-backup.ts` prepara segmentos y llama a la misma importación dentro de una transacción de escritura. `ChatRepository.prepareImport` contribuye al lote. La sincronización comparte el control de revisión.

## Goals / Non-Goals

Aislar reglas que puedan comprobarse con entradas sintéticas y mantener las garantías de cada operación. La referencia es Node y SQLite en Windows, con compatibilidad del Worker. Se conservan el núcleo TypeScript, la API pública y las decisiones de los ADR [0002](../../../../docs/adr/0002-evaluar-nucleo-analitico-rust.md) y [0003](../../../../docs/adr/0003-escritorio-tauri.md).

## Decisions

- Extraer primero las decisiones puras de identidad, mezcla de contexto y conservación de evidencia. Mantener la lectura de la revisión y de los registros actuales junto al reintento para evitar usar un estado anterior.
- Separar la preparación de registros de la publicación. El dueño de la transacción conserva las escrituras de perfil, detalles, referencias y conversaciones. El formato segmentado conserva su validación de manifiesto, puntos de reanudación y transacción exterior. Evitar una capa genérica que oculte esas diferencias.
- Comparar resultados por las rutas públicas de lectura y exportación. Fijar reloj e IDs sintéticos o documentar campos variables. Comparar relaciones, estados de revisión, procedencia y citas además de recuentos. Mantener perfiles con identificadores de partida coincidentes como control negativo.

## Risks / Trade-offs

Agrupar escrituras de otra forma puede cambiar el límite de sentencias o dejar efectos parciales. Inyectar fallos tras preparar datos y al publicar. Medir bytes, sentencias y latencia con las mismas entradas y conservar cada extracción en un commit reversible. Ante una diferencia de datos, aislar el caso y revertir la extracción antes de continuar.
