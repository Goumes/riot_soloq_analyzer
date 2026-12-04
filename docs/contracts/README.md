# Contratos de SoloQ Lab

| Frontera | Fuente y comprobación |
|---|---|
| Análisis, Riot y copia v3 | El [contrato v3](analysis-domain-v3.md) enlaza los validadores y fixtures de semántica, unidades, identidad y evidencia. El parser ejecutable valida la copia y el repositorio comprueba sus vínculos. |
| Almacenamiento | Las migraciones en `web/drizzle/` definen el historial SQL. La [prueba de migración](../../web/tests/data-migration-contract.test.ts) verifica el paso de 0003 a 0004 con los objetos de origen. La instalación nueva usa D1 y recupera datos mediante la copia v3. |
| Callback local del Coach | `coachToolRequestSchema` en `web/lib/domain/chat.ts` valida el cuerpo de `POST /api/coach/tools`. Su [JSON Schema derivado](coach-tool-request.schema.json) se comprueba en la suite web. El productor Python y el handler TypeScript usan el mismo [fixture sintético](../../web/tests/fixtures/coach-pattern-contract.json). |
| Argumentos del Coach | El catálogo Python anuncia los argumentos y el servidor aplica sus comprobaciones por herramienta en `runCoachTool`. El fixture ejecutable cubre `get_pattern_examples`. |
| HTTP interno y motor | Los validadores web controlan la API interna y el modelo TypeScript gobierna las unidades del motor. OpenAPI se evaluará cuando un cliente independiente requiera una interfaz estable. El contrato de cálculo se fijará en el ADR que elija la frontera del motor. |

Para regenerar el esquema del callback tras un cambio de contrato, ejecuta desde la raíz:

```bash
node --experimental-transform-types --input-type=module -e '
  import { z } from "./web/node_modules/zod/index.js";
  import { coachToolRequestSchema } from "./web/lib/domain/chat.ts";
  console.log(JSON.stringify(z.toJSONSchema(coachToolRequestSchema), null, 2));
' > docs/contracts/coach-tool-request.schema.json
```

La comprobación de CI compara este archivo con el resultado del validador real. La autenticación, el tamaño del cuerpo y la asociación con el turno activo se comprueban en el servidor.

Los límites enteros de una herramienta siguen la semántica de JSON Schema. Una representación decimal sin parte fraccionaria, como `1.0`, conserva el mismo valor que `1`. [Tipos numéricos](https://json-schema.org/understanding-json-schema/reference/numeric#integer).
