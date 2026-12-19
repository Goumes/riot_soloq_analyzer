// The native host must supply an opaque, stable event ID. No process data
// leaves the host. There is deliberately no production provider until 2.3.
export type StopSource = (
  signal: (id: string) => void,
  failed: () => void,
) => () => void;
export type CheckResult =
  "new" | "empty" | "busy" | "failed" | { pause: number };
export function listenAfterGame(
  source: StopSource | undefined,
  enabled: boolean,
  check: () => Promise<CheckResult>,
  notice: (message: string) => void,
) {
  let closed = false;
  let last: string | undefined;
  let generation = 0;
  let waiting = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unsubscribe: (() => void) | undefined;
  function cancel() {
    generation++;
    waiting = false;
    clearTimeout(timer);
  }
  function close() {
    if (closed) return;
    closed = true;
    cancel();
    unsubscribe?.();
  }
  function failed() {
    if (closed) return;
    close();
    notice("La detección se interrumpió. Puedes actualizar manualmente.");
  }
  async function attempt(token: number, retry: boolean) {
    if (closed || token !== generation) return;
    const result = await check().catch(() => "failed" as const);
    if (closed || token !== generation) return;
    if (!retry && (result === "empty" || typeof result === "object")) {
      const seconds =
        typeof result === "object" ? Math.max(60, result.pause) : 60;
      if (seconds <= 2147483) {
        timer = setTimeout(() => void attempt(token, true), seconds * 1000);
        return;
      }
    }
    waiting = false;
    if (result !== "new" && result !== "busy")
      notice("No se confirmaron novedades. Puedes actualizar manualmente.");
  }
  if (enabled && source) {
    try {
      unsubscribe = source((id) => {
        if (closed || waiting || last === id) return;
        last = id;
        waiting = true;
        void attempt(++generation, false);
      }, failed);
      if (closed) unsubscribe();
    } catch {
      failed();
    }
  }
  return { close, manualSuccess: cancel };
}
