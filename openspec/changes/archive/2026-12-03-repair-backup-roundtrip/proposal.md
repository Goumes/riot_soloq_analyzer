## Why

El exportador reúne todo el perfil, pero la importación v3 limita cada solicitud y archivo. Una copia propia con más de 1.000 partidas puede quedar inutilizable.

## What Changes

- Admitir hasta 1.500 partidas en copias completas v3 compactas, sujetas al tamaño del archivo y al presupuesto de escritura. Mantener el límite de 1.000 para historiales v3.
- Rechazar explícitamente una exportación fuera de esos límites antes de ofrecer una descarga. Conservar ambos flujos de importación y la publicación atómica.

### Dependencies

- `audit-existing-architecture` aporta la reproducción sintética y el mapa de relaciones que deben sobrevivir.

## Capabilities

### New Capabilities

### Modified Capabilities

- `openspec/specs/private-data-persistence/spec.md` garantiza los límites del flujo de restauración y la recuperación segura tras un fallo.

## Impact

Exportación, importación, persistencia D1, interfaz de datos y migración mediante archivos.

La restauración de conjuntos que superen un archivo o el presupuesto atómico queda en la hoja de ruta. Requiere decidir un protocolo de preparación y publicación por separado.
