"use client";
import { useEffect, useRef, useState } from "react";
import { api, currentProfileId } from "@/lib/client/api";
import { reviewingReplay } from "@/lib/client/history-return";
import type { PreparationStatus } from "@/lib/domain/replay-control";
import { Button } from "./shared";

const feedback: Record<PreparationStatus, string> = {
  replayReported:
    "League indica que está reproduciendo una repetición. Comprueba que sea la partida elegida.",
  uncertainReplay:
    "League indica que hay una repetición, pero no se pudo confirmar la versión o descartar una partida activa.",
  gamePending:
    "League indica que hay una partida activa. SoloQ ha cerrado la revisión y restaurará el ajuste cuando se cierre el juego.",
  gameReported:
    "League indica que hay una partida activa. No se ha vinculado el reproductor.",
  opening:
    "League aceptó la solicitud de apertura. Cuando acabes, cierra la repetición y termina la revisión aquí.",
  client:
    "No se pudo conectar con el cliente de League. Ábrelo, inicia sesión y vuelve a intentarlo.",
  clientTls:
    "No se pudo validar la conexión segura con el cliente de League. Puedes abrir la repetición manualmente.",
  clientOwner:
    "No se pudo verificar el proceso del cliente de League. Puedes abrir la repetición manualmente.",
  clientProtocol:
    "El cliente de League no respondió como se esperaba. Comprueba que has iniciado sesión.",
  region:
    "La región del cliente no coincide con la de la partida. Comprueba tu cuenta de League.",
  account:
    "La cuenta de League no coincide con el perfil activo. Cambia de cuenta o de perfil.",
  accountUnknown:
    "No se pudo verificar la cuenta de League. Puedes abrir la repetición manualmente.",
  clientBusy:
    "League no está listo para abrir repeticiones. Comprueba si hay una actualización pendiente.",
  metadata:
    "League no pudo confirmar la disponibilidad. Puedes reintentarlo o revisar la partida por texto.",
  incompatible:
    "La repetición no es compatible con esta versión de League. Puedes revisar la partida por texto.",
  expired:
    "League indica que la repetición no está disponible. Puedes revisar la partida por texto.",
  downloading:
    "La descarga sigue pendiente en League. Cuando termine, vuelve a pulsar Abrir repetición.",
  launchFailed:
    "League no confirmó la apertura. Comprueba el cliente antes de volver a intentarlo.",
  cancelled:
    "Terminó la espera. Si League ya aceptó una descarga, puede continuar en el cliente.",
  enabled:
    "Replay API activada temporalmente. Abre ahora la repetición descargada en League.",
  already:
    "Replay API ya estaba activada. Abre la repetición en League. Conservaremos tu ajuste.",
  running:
    "Vuelve al inicio del cliente de League y cierra cualquier partida o repetición antes de intentarlo.",
  pending:
    "Restauración pendiente. Cierra la repetición. SoloQ lo reintentará mientras esté abierto y al iniciarse.",
  restored: "Ajuste de League restaurado.",
  unchanged: "Revisión terminada. Se conservó tu ajuste de League.",
  busy: "Ya hay otra revisión preparada.",
  conflict: "La configuración ha cambiado. SoloQ ha evitado sobrescribirla.",
  unavailable:
    "No se pudo completar la operación. Cierra la partida o repetición y vuelve a intentarlo.",
};

function send(
  endpoint: string,
  profile: string,
  token: string,
  action: "start" | "finish" | "launch",
  signal?: AbortSignal,
) {
  return api<{ status: PreparationStatus }>(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify({ action, token }),
      keepalive: action === "finish",
      signal,
    },
    profile,
  );
}

export function ReplayPreparation({
  profile,
  match,
  onPreparing,
  onOpened,
}: {
  profile: string;
  match: string;
  onPreparing: (busy: boolean) => void;
  onOpened: () => void;
}) {
  const endpoint = "/api/replay-settings/" + encodeURIComponent(match);
  const review = useRef<string | null>(null);
  const pending = useRef<AbortController | null>(null);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState<"launch" | "start" | "finish" | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    function finish() {
      pending.current?.abort();
      pending.current = null;
      const token = review.current;
      review.current = null;
      if (token) {
        reviewingReplay(false, window, token);
        void send(endpoint, profile, token, "finish").catch(() => {
          if (currentProfileId() === profile)
            void send(endpoint, profile, token, "finish").catch(() => {});
        });
      }
    }
    function hide() {
      finish();
      setActive(false);
      setBusy(null);
      setMessage("");
    }
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("pagehide", hide);
      finish();
    };
  }, [endpoint, profile]);

  async function toggle(action: "launch" | "start" | "finish") {
    if (pending.current || currentProfileId() !== profile) return;
    const token = review.current ?? crypto.randomUUID();
    const controller = new AbortController();
    pending.current = controller;
    review.current = token;
    onPreparing(true);
    setBusy(action);
    setMessage("");
    reviewingReplay(true, window, token);
    try {
      const { status } = await send(
        endpoint,
        profile,
        token,
        action,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const prepared = [
        "enabled",
        "already",
        "opening",
        "replayReported",
        "uncertainReplay",
      ].includes(status);
      if (!prepared) {
        review.current = null;
        reviewingReplay(false, window, token);
      }
      setActive(prepared);
      if (status === "replayReported") onOpened();
      setMessage(feedback[status]);
    } catch {
      if (controller.signal.aborted) return;
      // Release a possibly prepared session even when the response was lost.
      try {
        const result = await send(endpoint, profile, token, "finish");
        if (controller.signal.aborted) return;
        review.current = null;
        reviewingReplay(false, window, token);
        setActive(false);
        setMessage(
          result.status === "pending" ? feedback.pending : feedback.unavailable,
        );
      } catch {
        if (!controller.signal.aborted) {
          setActive(true);
          setMessage(feedback.unavailable);
        }
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(null);
        onPreparing(false);
      }
    }
  }
  return (
    <div>
      {active ? (
        <Button disabled={!!busy} onClick={() => toggle("finish")}>
          {busy ? "Restaurando…" : "Terminar revisión oficial"}
        </Button>
      ) : (
        <>
          <p>
            Con el cliente de League abierto, SoloQ solicitará la descarga si
            hace falta y activará Replay API hasta que termines la revisión.
          </p>
          <div className="vod-actions">
            <Button disabled={!!busy} onClick={() => toggle("launch")}>
              {busy === "launch"
                ? "Comprobando y preparando…"
                : "Abrir repetición"}
            </Button>
            {busy === "launch" ? (
              <Button
                variant="ghost"
                onClick={() => {
                  pending.current?.abort();
                  pending.current = null;
                  void toggle("finish");
                }}
              >
                Cancelar espera
              </Button>
            ) : (
              <Button
                variant="ghost"
                disabled={!!busy}
                onClick={() => toggle("start")}
              >
                {busy === "start"
                  ? "Preparando…"
                  : "Preparar para abrir manualmente"}
              </Button>
            )}
          </div>
        </>
      )}
      <p role="status">{message}</p>
    </div>
  );
}
