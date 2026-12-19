export type CheckResult =
  "new" | "empty" | "busy" | "failed" | { pause: number };
export function listenOnReturn(
  check: (isActive: () => boolean) => Promise<CheckResult>,
  notice: (message: string) => void,
  host: EventTarget = window,
  page: EventTarget & Pick<Document, "visibilityState" | "hasFocus"> = document,
) {
  let awaySince: number | undefined;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const active = () => page.visibilityState === "visible" && page.hasFocus();

  function cancel() {
    generation++;
    clearTimeout(timer);
  }
  function leave() {
    awaySince ??= Date.now();
    cancel();
  }
  function resume() {
    if (!active() || awaySince === undefined) return;
    const duration = Date.now() - awaySince;
    awaySince = undefined;
    if (duration >= 60_000) void attempt(generation, false);
  }
  function visibility() {
    if (page.visibilityState === "visible") resume();
    else leave();
  }
  function reset() {
    awaySince = undefined;
    cancel();
  }
  async function attempt(token: number, retry: boolean) {
    const isActive = () => token === generation && active();
    if (!isActive()) return;
    const result = await check(isActive).catch(() => "failed" as const);
    if (!isActive()) return;
    if (!retry && (result === "empty" || typeof result === "object")) {
      const seconds =
        typeof result === "object" ? Math.max(60, result.pause) : 60;
      if (seconds <= 2147483) {
        timer = setTimeout(() => void attempt(token, true), seconds * 1000);
        return;
      }
    }
    if (result === "empty")
      notice("No se confirmaron novedades. Puedes actualizar manualmente.");
  }

  host.addEventListener("blur", leave);
  host.addEventListener("focus", resume);
  host.addEventListener("pagehide", reset);
  page.addEventListener("visibilitychange", visibility);
  return {
    manualSuccess: cancel,
    close() {
      reset();
      host.removeEventListener("blur", leave);
      host.removeEventListener("focus", resume);
      host.removeEventListener("pagehide", reset);
      page.removeEventListener("visibilitychange", visibility);
    },
  };
}
