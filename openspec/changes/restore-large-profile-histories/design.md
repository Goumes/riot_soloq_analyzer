# Design

## Context

Un perfil puede crecer con varias importaciones y superar los límites de un documento. La protección de la trayectoria de entrenamiento exige un respaldo restaurable para ese perfil.

## Goals / Non-Goals

La entrega se limita a los recorridos y requisitos de esta propuesta. Se conservan los contratos vigentes y el núcleo TypeScript acordado en el ADR 0002.

## Decisions

Conservar la restauración v3. Probar un manifiesto con versión, tamaños, huellas y orden de segmentos, ligado al perfil autorizado. Preparar la restauración en estado temporal y publicar tras validar referencias. Medir el caso de 1501 partidas y casos que alcancen límites por bytes o sentencias antes de fijar el protocolo.

## Risks / Trade-offs

Acordar con `version-analysis-provenance` qué metadatos viajan en la copia. Medir crecimiento y retención de bloques vivos y obsoletos; retirar bloques solo tras verificar todas las referencias y el respaldo.
