# Qué evidencia se puede reutilizar entre hitos

Corte del 18 de diciembre de 2026 en `develop` [3704f15](https://github.com/Goumes/riot_soloq_analyzer/commit/3704f1529f0cb3bb4e2e2ca1a1b069fbd2adf75c). Protocolo 1.1 de `validate-strategic-outcomes`, complementario a la [matriz de la visión](strategic-vision.md).

**La comparación local reproduce las cinco huellas y el trabajo SQL del núcleo de perfiles.** La última referencia instalada sigue siendo RC.6. El código de la interfaz cambió después y requiere su propia aceptación Windows. La evidencia disponible permite comparar corrección de datos y casos de navegación en Chromium. Quedan abiertos el rendimiento instalado, la experiencia de los jugadores y el dictamen global.

## Referencias y alcance

Para una regresión de código, comparar con el primer padre del merge y registrar el SHA ensayado. Para una entrega, identificar también instalador, manifiesto, entorno, muestra y guion. Si cambia un elemento, reutilizar solo las propiedades que se hayan comprobado equivalentes. Separar los tiempos de entornos distintos.

| Hito y referencia anterior | Qué se comprobó | Límite de reutilización |
|---|---|---|
| [Procedencia](../../openspec/changes/archive/2026-12-06-version-analysis-provenance/tasks.md), `97782bc` → `9531260` | El árbol web de `db075b4` coincide con el integrado. WSL2 x64, Node 22.23.4, 249 pruebas web. Cambiar una muerte de 990 a 830 s distingue la vigencia de CS/min y la cronología. | Repetir ante cambios de cohorte, normalización, fuente o definición. La prueba cubre trazabilidad, sin inferir mejora del jugador. |
| [Copias v3](../../openspec/changes/archive/2026-12-12-restore-large-profile-histories/evidence/v3-budget.md), `9531260` → `9a0f8d5` y [v4](../../openspec/changes/archive/2026-12-12-restore-large-profile-histories/evidence/v4-roundtrip.md), `9a0f8d5` → `7305dba` | Fuentes `a264a53` y `53f3cf4`, combinaciones de prueba `28bb778` y `57e67c6`. Windows Server 2025 x64, Node 22.23.5. V3 exportó 1.500 y rechazó 1.501 con HTTP 413. V4 restauró 1.501, 11.834.177 bytes, [huella ef8695b…](../../openspec/changes/archive/2026-12-12-restore-large-profile-histories/evidence/v4-roundtrip-windows-x64.json). | Conservar el límite observado de v3 y la ida y vuelta de aquella muestra. El guion posterior añade un PUUID anterior y cambia la muestra. Los 33 bytes adicionales no demuestran una regresión. |
| [Coach](../../openspec/changes/archive/2026-12-15-redesign-ai-coaching/evidence/coach-corpus-v1.md), `05281cf` → `e7d72a3` → `efab7b8` | El código web y del puente de `b9253f5` coincide con el último merge. WSL2 x64, Node 22.23.4, Python 3.12.11, Codex 0.174.0, gpt-6.3-astra low. Cinco turnos, cinco controles negativos y trece referencias resueltas. | Reutilizar corpus y rúbrica. Repetir con el modelo, puente, fuentes y permisos del candidato. La muestra sintética no mide utilidad sostenida. |
| [RC.6](../../openspec/changes/archive/2026-12-18-streamline-desktop-delivery/tasks.md#4-publicar-por-hitos), `90cda8f` → `0021fbc` | Coinciden desktop, web, coach_bridge y experiments/large-backups. El tag v2.0.0-rc.6 apunta a `90cda8f`. Windows 10.0.26100.0 x64. Identificación del paquete abajo. | Usar como referencia instalada. Las herramientas de desarrollo y CI cambiaron. La igualdad de esos directorios no acredita reproducibilidad binaria. |
| [Flujo de desarrollo](../../openspec/changes/archive/2026-12-18-streamline-development-loop/evidence.md), `be3524a` → `07d4e4e` | Árbol idéntico a `197e3b1`. [CI](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50367666979) y [OpenSpec](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50367667092) pasaron. Siete jobs, un ensayo nativo y otro de instalador en windows-2025. | Comparar solo clases de cambio equivalentes. Las huellas de cinco entradas Cargo y Python acreditan el inventario de partida. Verificar licencias y dependencias que efectivamente se distribuyan. |
| [Perfiles](../../openspec/changes/archive/2026-12-18-stabilize-profile-core/tasks.md), `0021fbc` → `43f5aee` | `29b0064` se midió en WSL2. `98156ef` cambió formato en dos archivos. El [ensayo Windows](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50373635061/job/155406739117) usó Node 22.24.0, Windows x64 10.0.26100 y `a835c64`. Se verificó el mismo árbol Git `95531b44746f148ed991523eb64d798a79f3e4b0` en la combinación de prueba, la cabeza y el merge. | Reutilizar integridad y aislamiento del servicio a esa escala. RSS conjunto de servicio y cliente, sin presupuesto atribuible a la ventana. |
| [Interfaz, PR 51](https://github.com/Goumes/riot_soloq_analyzer/pull/51), `156f2f6` → `3704f15` | `127878e` y el merge difieren solo en el acta. Árbol idéntico a `732fc0d`. WSL2 x64, Node 22.23.4 y Playwright 1.64.1, 20 pruebas de Evolución, perfiles y UX. [CI](https://github.com/Goumes/riot_soloq_analyzer/actions/runs/50385945866) omitió Windows e instalador. | Conservar foco, retorno, aislamiento y vídeo VP8 en Chromium. La redistribución a 720 × 500 deja pendiente el zoom real de WebView2. |

### Identidad del paquete

La [publicación privada](https://github.com/Goumes/soloq-lab-private-releases/releases/tag/v2.0.0-rc.6) sigue identificada por `488148630`. Se contrastaron nombre, ID y digest SHA-256 de los cuatro activos de la API con el acta. El instalador `901896762` ocupa 240.313.135 bytes y su SHA-256 es `28e1109138b188fa44890988117c0ad3020e0f9df415b146a1dadaee5d1c254a`. Se verificaron metadatos. La verificación sobre los bytes descargados corresponde al [reintento original](https://github.com/Goumes/soloq-lab-private-releases/actions/runs/50335813300).

RC.6 carecía de firma Authenticode. La exención de interrupción deliberada y la aceptación del rendimiento por el responsable se circunscriben a ese paquete. Dos descargas del mismo artefacto cuentan como una sola compilación. RC.7 quedó reservada para ensayos. La web `937e895` y Electron v1.9.0 (`8ef2634`) sirven de contexto histórico solo con tareas equivalentes.

## Réplica del núcleo de perfiles

Se siguió la [matriz previa](../../openspec/changes/archive/2026-12-18-stabilize-profile-core/tasks.md) con dos procesos por revisión, SQLite nuevo en cada ejecución, WSL2 6.18.58.1 x64 y Node 22.23.4. La base salió de `git archive 0021fbc web desktop experiments/large-backups`. Se reutilizaron las dependencias web del mismo lockfile y se sustituyó únicamente el guion en la copia temporal de la base. Se compiló la web de ambas revisiones. Hubo solapamiento con la compilación durante la preparación, por lo que se excluyen tiempos y RSS de la comparación.

| Entrada común | SHA-256 |
|---|---|
| Guion segmented-roundtrip.mjs de `d5a7e56` | `d3a8deba09659edaa837565c1025c0aaeea452e65fffab74a5fdbbd20adfe4a3` |
| instrument.mjs | `9a789ce9b3876668718a87bdb1f5767e988cc4a3b4864cf6a4e2f3e2dc27b082` |
| riot-parity.json | `6e1d5ba05ea8794d813047a18b5f310959fca9d483151fb3c4ec11ecc0d92bd1` |
| web/package-lock.json | `6407ffacfe4ff674d3d99c9f2b42220430d58c9dadaa6e62201d9c2567c0de1c` |

Las cuatro ejecuciones conservaron las [cinco huellas del guion](../../experiments/large-backups/segmented-roundtrip.mjs), con alta y actualización v3 de 1.001 partidas, bootstrap, detalle, perfil secundario y copia v4 de 1.501 partidas. La copia v4 ocupó 11.834.210 bytes, SHA-256 `d4cee8f18cdd6bf12735714e7e2511e3f63c3cc7e462905cf7999c8b29de2059`. Cero llamadas a transportes externos instrumentados. Coincidieron las 29 solicitudes en orden, método, ruta, estado, bytes y contadores SQL.

### Reproducción

En cada árbol compilado, ejecutar dos veces `GITHUB_SHA=<SHA completo del árbol> node --experimental-transform-types experiments/large-backups/segmented-roundtrip.mjs`, guardando la salida JSON de cada ejecución por separado. Usar el guion idéntico en ambos. Guardar este bloque como comparador Python y pasarle los cuatro JSON en cualquier orden.

```python
import collections, hashlib, json, pathlib, sys

runs = [json.loads(pathlib.Path(f).read_text()) for f in sys.argv[1:]]
assert collections.Counter(r["sha"] for r in runs) == {
    "0021fbc1d04b6232c95ae75cb1de3ac12274434e": 2,
    "3704f1529f0cb3bb4e2e2ca1a1b069fbd2adf75c": 2,
}
for r in runs:
    assert r["outbound"] == 0 and r["matches"] == 1501 and r["bytes"] == 11834210
    assert r["sha256"] == "d4cee8f18cdd6bf12735714e7e2511e3f63c3cc7e462905cf7999c8b29de2059"
    for key in ("platform", "architecture", "os", "node", "fingerprints"):
        assert r[key] == runs[0][key]
    rows = [{k: v for k, v in row.items() if k != "ms"} for row in r["measurements"]]
    encoded = json.dumps(rows, sort_keys=True, separators=(",", ":")).encode()
    assert len(rows) == 29 and hashlib.sha256(encoded).hexdigest() == "9b706947cf9ab619b649771c6017dc732229c3c867261b15976d353e89a380fe"
```

## Revisión independiente y nuevas mediciones

Un único revisor independiente de solo lectura, agente `matrix_review`, contrastó las actas y los cambios de árboles en `3704f15` para las cuatro disciplinas. El coordinador ejecutó la réplica y comprobó los SHA. La revisión se limita al protocolo. Cada evaluación posterior requiere un revisor ajeno a la implementación evaluada.

| Disciplina revisada | Condición para ampliar la evidencia |
|---|---|
| Arquitectura | En 2.2 repetir en el paquete real los presupuestos del [ADR 0003](../adr/0003-escritorio-tauri.md). Apertura <3 s, reapertura <1,5 s, dashboard <500 ms, navegación y filtros <100 ms, CPU en reposo <1 %, RAM atribuible <200 MB y fluidez. Registrar CPU, red y bytes por fase. |
| Datos y estadística | En 2.2 separar las escalas 100, 1.000, 10.000 y 100.000. Registrar límites rechazados, calentamientos y suficientes repeticiones antes de estimar p95. Dos muestras por versión solo acreditan repetición de resultados deterministas. Al reactivar la evaluación longitudinal, exigir ventanas posteriores, selección, cobertura, abandono e incertidumbre de voluntarios. |
| Seguridad y QA | En 2.2 revisar licencias del paquete y repetir migración, aislamiento y Coach con fixtures comunes. En 2.3 comparar dos compilaciones limpias, procedencia y diferencias, e instalar, actualizar, interrumpir y recuperar en Windows con SHA-256 identificado. Mantener separada cualquier garantía alojada. |
| UX | Para afirmar una mejora comparativa, contrastar RC.6 y candidato con el mismo guion para identificar progreso, abrir evidencia y elegir entrenamiento. Registrar éxito, tiempo y errores por tarea, ventana y participante. Incluir escritorio amplio, teclado, lector, contraste, vídeo local y zoom real al 200 %. Conservar resultados sintéticos separados de la evaluación con jugadores. |
