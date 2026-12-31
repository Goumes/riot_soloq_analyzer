"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { api, ApiError, currentProfileId } from "@/lib/client/api";
import { reviewingReplay } from "@/lib/client/history-return";
import type { ReplayCommand, ReplayState } from "@/lib/domain/replay-control";
import { ReplayCaptures, type CaptureRequest } from "./replay-captures";
import { Button, clock } from "./shared";

export function OfficialReplay({
  profile,
  match,
  threadId,
  selected,
  busy,
  mark,
}: {
  profile: string;
  match: string;
  threadId?: string;
  selected?: number;
  busy: boolean;
  mark: (time: number) => Promise<void>;
}) {
  const endpoint = "/api/replay/" + encodeURIComponent(match);
  const [state, setState] = useState<ReplayState | null>(null);
  const [windowStatus, setWindowStatus] =
    useState<ReplayState["windowStatus"]>();
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const queued = useRef<(() => void) | null>(null);
  const current = useRef<string | null>(null);
  useEffect(() => {
    function close() {
      queued.current = null;
      pending.current?.abort();
      pending.current = null;
      const link = current.current;
      current.current = null;
      if (link)
        void api(
          endpoint,
          {
            method: "POST",
            body: JSON.stringify({ action: "close", link }),
            keepalive: true,
          },
          profile,
        ).catch(() => {});
      reviewingReplay(false);
    }
    function hide() {
      close();
      setState(null);
      setWaiting(false);
    }
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("pagehide", hide);
      close();
    };
  }, [endpoint, profile]);

  async function run(
    command: ReplayCommand,
    pin = false,
    capture?: CaptureRequest,
  ) {
    if (currentProfileId() !== profile) return;
    if (pending.current) {
      if (command.action !== "read" || pin) {
        queued.current = () => {
          if ("link" in command && current.current === command.link)
            void run(command, pin, capture);
        };
        setWaiting(true);
      }
      return;
    }
    if (capture?.signal.aborted) return;
    if (["preview", "window", "link"].includes(command.action))
      setWindowStatus(undefined);
    const controller = new AbortController();
    pending.current = controller;
    if (command.action !== "read" || pin) setWaiting(true);
    if (command.action === "link") {
      setError("");
      reviewingReplay(true);
    }
    function cancelPreview() {
      if (command.action !== "preview") return;
      void api(
        endpoint,
        {
          method: "POST",
          body: JSON.stringify({
            action: "cancelPreview",
            link: command.link,
            requestId: command.requestId,
          }),
          keepalive: true,
        },
        profile,
      ).catch(() => {});
    }
    capture?.signal.addEventListener("abort", cancelPreview, { once: true });
    try {
      const next = await api<ReplayState | null>(
        endpoint,
        {
          method: "POST",
          body: JSON.stringify(command),
          signal: controller.signal,
        },
        profile,
      );
      if (controller.signal.aborted || currentProfileId() !== profile) return;
      current.current = next?.link ?? null;
      if (next && capture) {
        const { preview, ...rest } = next;
        setState(rest);
        if (!capture.signal.aborted) capture.receive(preview);
      } else setState(next);
      if (command.action === "window")
        setWindowStatus(next?.windowStatus ?? "unknown");
      setError("");
      if (!next) reviewingReplay(false);
      if (pin && next) void mark(Math.floor(next.playback.time));
    } catch (error) {
      if (controller.signal.aborted) return;
      reviewingReplay(false);
      current.current = null;
      setState(null);
      const reason =
        error instanceof ApiError && error.status === 409
          ? error.message
          : "No se pudo contactar con el servicio local.";
      setError(
        (command.action === "link"
          ? "No se pudo vincular. "
          : "Se perdió el vínculo. ") + reason,
      );
    } finally {
      capture?.signal.removeEventListener("abort", cancelPreview);
      if (pending.current === controller) {
        pending.current = null;
        setWaiting(false);
        const next = queued.current;
        queued.current = null;
        next?.();
      }
    }
  }
  const poll = useEffectEvent((link: string) => {
    void run({ action: "read", link });
  });
  const link = state?.link;
  const linked = !!state && state.source !== "pending";
  useEffect(() => {
    if (!linked || !link) return;
    const timer = setInterval(() => poll(link), 1000);
    return () => clearInterval(timer);
  }, [linked, link]);
  return (
    <div>
      {error && <p role="status">{error}</p>}
      {!state && (
        <p className="muted">
          Cuando veas el mapa, vincula la repetición para consultar el reloj y
          controlar la reproducción.
        </p>
      )}
      {!state ? (
        <Button disabled={waiting} onClick={() => run({ action: "link" })}>
          {waiting ? "Verificando repetición…" : "Vincular repetición oficial"}
        </Button>
      ) : (
        <div className="vod-actions">
          {state.source === "pending" ? (
            <>
              <span>
                El juego no indica la partida. ¿Estás viendo la repetición de{" "}
                {match}?
              </span>
              <Button
                disabled={waiting}
                onClick={() => run({ action: "confirm", link: state.link })}
              >
                Sí, corresponde a esta partida
              </Button>
            </>
          ) : (
            <>
              <span>
                {state.source === "manual"
                  ? "Vínculo manual"
                  : "Partida verificada"}{" "}
                · {clock(Math.floor(state.playback.time))}
              </span>
              <Button
                disabled={waiting}
                onClick={() =>
                  run({
                    action: state.playback.paused ? "resume" : "pause",
                    link: state.link,
                  })
                }
              >
                {state.playback.paused ? "Reanudar" : "Pausar"}
              </Button>
              {selected !== undefined && (
                <Button
                  disabled={waiting}
                  onClick={() =>
                    run({ action: "seek", link: state.link, time: selected })
                  }
                >
                  Saltar a {clock(selected)}
                </Button>
              )}
              <Button
                disabled={waiting || busy}
                onClick={() => run({ action: "read", link: state.link }, true)}
              >
                Marcar desde la repetición
              </Button>
              <Button
                variant="ghost"
                disabled={waiting}
                onClick={() => run({ action: "window", link: state.link })}
              >
                Comprobar ventana
              </Button>
              <ReplayCaptures
                key={JSON.stringify([
                  profile,
                  match,
                  state.link,
                  threadId,
                  selected,
                ])}
                playback={state.playback}
                waiting={waiting}
                capture={(time, request) =>
                  void run(
                    {
                      action: "preview",
                      link: state.link,
                      time,
                      requestId: crypto.randomUUID(),
                    },
                    false,
                    request,
                  )
                }
              />
              {windowStatus && (
                <p role="status">
                  {
                    {
                      unique:
                        "Se detectó una única ventana estable del reproductor.",
                      missing:
                        "No se encontró una ventana visible. Restaura la ventana de League y vuelve a comprobar.",
                      multiple:
                        "Se detectaron varias ventanas del reproductor.",
                      unstable:
                        "La ventana cambió durante la comprobación. Vuelve a intentarlo.",
                      unknown:
                        "Windows no pudo comprobar la ventana del reproductor.",
                    }[windowStatus]
                  }{" "}
                  No se tomó ninguna captura.
                </p>
              )}
            </>
          )}
          <Button
            variant="ghost"
            disabled={waiting}
            onClick={() => run({ action: "close", link: state.link })}
          >
            Desvincular
          </Button>
        </div>
      )}
    </div>
  );
}
