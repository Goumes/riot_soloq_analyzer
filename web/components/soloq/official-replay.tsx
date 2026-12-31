"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { api, currentProfileId } from "@/lib/client/api";
import { reviewingReplay } from "@/lib/client/history-return";
import type { ReplayCommand, ReplayState } from "@/lib/domain/replay-control";
import { Button, clock } from "./shared";

function leadIn(seconds: number) {
  return Math.max(0, seconds - 10);
}

export function ManualReplay({ selected }: { selected?: number }) {
  const [watching, setWatching] = useState(false);
  useEffect(() => {
    if (!watching) return;
    reviewingReplay(true);
    return () => reviewingReplay(false);
  }, [watching]);
  return (
    <div className="manual-replay">
      <Button
        variant="ghost"
        aria-expanded={watching}
        onClick={() => setWatching(!watching)}
      >
        {watching ? "Terminar revisión manual" : "Estoy viendo la repetición"}
      </Button>
      {watching && (
        <div role="status">
          <p>
            Control manual · SoloQ no está conectado al reproductor de League.
          </p>
          <p>
            {selected === undefined
              ? "Elige una jugada o pausa la repetición e introduce el minuto que ves en pantalla."
              : selected === 0
                ? "Pausa en 0:00 para revisar cómo empezaste la partida."
                : "Mira desde " +
                  clock(leadIn(selected)) +
                  " y pausa en " +
                  clock(selected) +
                  ". ¿Qué opciones tenías?"}
          </p>
        </div>
      )}
    </div>
  );
}

export function OfficialReplay({
  profile,
  match,
  selected,
  busy,
  setPinning,
  mark,
}: {
  profile: string;
  match: string;
  selected?: number;
  busy: boolean;
  setPinning: (value: boolean) => void;
  mark: (time: number) => Promise<void>;
}) {
  const endpoint = "/api/replay/" + encodeURIComponent(match);
  const [state, setState] = useState<ReplayState | null>(null);
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const queued = useRef<(() => void) | null>(null);
  const current = useRef<string | null>(null);
  useEffect(() => {
    function close() {
      queued.current = null;
      setPinning(false);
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
  }, [endpoint, profile, setPinning]);

  async function run(command: ReplayCommand, pin = false) {
    if (currentProfileId() !== profile) return;
    if (pin) setPinning(true);
    if (pending.current) {
      if (command.action !== "read" || pin) {
        queued.current = () => {
          if ("link" in command && current.current === command.link)
            void run(command, pin);
        };
        setWaiting(true);
      }
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    if (command.action !== "read" || pin) setWaiting(true);
    if (command.action === "link") reviewingReplay(true);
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
      setState(next);
      setError("");
      if (!next) reviewingReplay(false);
      if (pin && next && next.source !== "pending")
        await mark(Math.floor(next.playback.time));
    } catch {
      if (controller.signal.aborted) return;
      reviewingReplay(false);
      current.current = null;
      setState(null);
      setError(
        "Se perdió el vínculo o no se pudo verificar la repetición. Puedes seguir por texto.",
      );
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setWaiting(false);
        const next = queued.current;
        queued.current = null;
        setPinning(false);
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
      {!state ? (
        <Button disabled={waiting} onClick={() => run({ action: "link" })}>
          Vincular repetición oficial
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
              {selected !== undefined && selected > 0 && (
                <Button
                  variant="secondary"
                  disabled={waiting}
                  onClick={() =>
                    run({
                      action: "seek",
                      link: state.link,
                      time: leadIn(selected),
                    })
                  }
                >
                  Ver desde {clock(leadIn(selected))}
                </Button>
              )}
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
