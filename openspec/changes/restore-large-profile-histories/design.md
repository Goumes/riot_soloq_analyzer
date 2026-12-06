# Design

## Context

Un perfil puede crecer con varias importaciones y superar los límites de un documento. La protección de la trayectoria de entrenamiento exige un respaldo restaurable para ese perfil.

## Goals / Non-Goals

El primer destino es el almacén local de Windows elegido en `integrate-tauri-desktop`. El Worker con D1 emulado conserva valor como entorno de regresión de su adaptador. Las cuotas alojadas se verifican al retomar ese producto.

## Decisions

Conservar la restauración v3. Probar un manifiesto con versión, tamaños, huellas y orden de segmentos, ligado al perfil autorizado. Preparar la restauración en estado temporal y publicar tras validar referencias. Medir el caso de 1501 partidas y casos que alcancen límites por bytes o sentencias antes de fijar el protocolo.

## Risks / Trade-offs

Conservar los metadatos de procedencia que forman parte de las instantáneas. Regenerar la caché y dejar fuera sus contadores locales. [Límite de intercambio](../archive/2026-12-06-version-analysis-provenance/design.md#decisions). Medir crecimiento y retención de bloques vivos y obsoletos; retirar bloques solo tras verificar todas las referencias y el respaldo.
