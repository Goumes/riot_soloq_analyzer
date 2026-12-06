# Design

## Context

El pipeline conserva cobertura y progreso de actualización. Las versiones de contratos y de instantáneas no bastan para identificar qué definición de métrica produjo un resultado histórico ni medir su obsolescencia.

## Goals / Non-Goals

La entrega se limita a los recorridos y requisitos de esta propuesta. Se conservan los contratos vigentes y el núcleo TypeScript acordado en el ADR 0002.

## Decisions

Versionar normalizador y catálogo en un primer conjunto de resultados consumido por Evolución y Coach. Derivar la clave de cálculo de sus fuentes y definiciones. Conservar instantáneas de turnos y la lectura de copias anteriores con versión desconocida explícita.

La primera pareja es CS/min del marcador y muertes posteriores a 840 segundos de la cronología comprobada. La clave del marcador usa su valor normalizado. La de cronología toma el contador, su cobertura, la duración y las muertes totales que validan el contador. Una corrección que no altere esas entradas conserva el cálculo. La versión de definición forma parte de la clave. Cuando la fuente declare una versión de normalización reconocida, se conserva. Los datos anteriores sin declaración siguen siendo legibles con normalización desconocida.

Evolución y Coach comparten el cálculo y la descripción de procedencia. La caché local de cada proceso es acotada y conserva resultados por sus entradas, sin usar PUUID, perfil ni IDs de partida. Las referencias métricas del Coach guardan los valores y las claves de dependencia en la instantánea del turno. Al leer una referencia se compara con el estado vigente del mismo perfil. Las referencias anteriores mantienen su lectura y las instantáneas nuevas conservan los resultados históricos al corregir una fuente.

La copia v3 conserva las fuentes y referencias existentes. Los nuevos metadatos de un turno viajan dentro de los datos de su instantánea v3. La caché y sus recuentos se reconstruyen localmente y quedan fuera de la copia. El contrato de segmentos reutiliza ese límite y preserva los datos de instantáneas como contenido versionado.

## Risks / Trade-offs

Registrar contadores agregados en el proceso local de resolución, cobertura, reintentos e invalidaciones. Probar que una lectura con las mismas fuentes reutiliza el resultado y que una actualización solo invalida dependencias afectadas. Coordinar esquema de intercambio con el responsable de las copias.
