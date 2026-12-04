## Context

El importador v3 conserva compatibilidad con datos previos, el cliente de Riot distingue plataforma y región, y la normalización convierte los milisegundos relativos de Riot a segundos en la cronología v3. La rotación de clave puede cambiar el PUUID usado con la API.

## Goals

Establecer la semántica del contrato v3 de identidad, cola, tiempo y evidencia, y comprobar sus representaciones actuales y heredadas.

## Decisions

- Identificar cuenta, perfil, partida, participante, evento y observación por su alcance. Conservar los alias de PUUID verificados y las claves de evidencia usadas en notas y chats.
- Adoptar las unidades del contrato v3 existente. Las fechas de partida usan milisegundos desde la época Unix y las cronologías usan segundos relativos al inicio. Las observaciones de rango usan fechas ISO, con distinción por cola.
- Compartir la comprobación de ámbito de plataforma en los límites que ya la aplican al historial o a las copias. Preservar el control más estricto de Match-V5 en la normalización de detalles. Usar el fixture de paridad anterior para comprobar unidades, ausencia y referencias de evidencia.

## Risks / Trade-offs

Una conversión ambigua puede cambiar el valor o reinterpretar un dato histórico. Cada caso ambiguo se documentará como entrada inválida o desconocida según la garantía vigente del formato, con un fixture que refleje la decisión.
