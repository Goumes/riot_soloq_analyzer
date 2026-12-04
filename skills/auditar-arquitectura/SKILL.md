---
name: auditar-arquitectura
description: Audita un límite de SoloQ Lab y traza comportamiento, contratos y evidencia antes de proponer un rediseño arquitectónico.
---

# Auditar un límite de SoloQ Lab

Para una revisión independiente de PR, aplica la [política del repositorio](../../docs/spec-driven-development.md#revisión-de-pull-requests) y usa el alcance asignado por el coordinador.

La entrada incluye la capacidad o flujo, la revisión Git y la pregunta de arquitectura. Consulta su spec y el índice de `docs/audit/`.

1. Traza el flujo desde su entrada pública hasta el resultado visible, el servicio externo y la escritura persistente. Identifica los propietarios de los tipos y los límites de confianza. Si la implementación web y el puente local ofrecen variantes, registra el alcance de cada una.
2. Ejecuta las pruebas más próximas. Usa fixtures sintéticos para reproducir defectos. Para D1 o Riot indica si la prueba usa SQLite, un emulador o transporte simulado. Relaciona cada afirmación con un fichero, un escenario o una ejecución.
3. Clasifica observaciones como verificadas, parciales, incorrectas, futuras, hipótesis o límites externos. Si dos consumidores discrepan, prueba la misma entrada en ambos y anota dónde se bifurcan.

Entrega la evidencia y prioridad de los hallazgos, las capacidades afectadas y el siguiente cambio comprobable. Vincula cualquier decisión de arquitectura con un ADR.
