"use client";
import { useEffect, useRef, useState } from "react";
import { api, currentProfileId } from "@/lib/client/api";
import { reviewingReplay } from "@/lib/client/history-return";
import type { PreparationStatus } from "@/lib/domain/replay-control";
import { Button } from "./shared";

const feedback: Record<PreparationStatus, string> = {
  enabled:
    "Replay API activada temporalmente. Abre ahora la repetición descargada en League.",
  already:
    "Replay API ya estaba activada. Abre la repetición en League. Conservaremos tu ajuste.",
  running:
    "Cierra la partida o repetición en League y vuelve a preparar la revisión.",
  pending:
    "Restauración pendiente. Cierra la repetición. SoloQ lo reintentará mientras esté abierto y al iniciarse.",
  restored: "Ajuste de League restaurado.",
  unchanged: "Revisión terminada. Se conservó tu ajuste de League.",
  busy: "Ya hay otra revisión preparada.",
  conflict: "La configuración ha cambiado. SoloQ ha evitado sobrescribirla.",
  unavailable:
    "No se pudo completar la operación. Comprueba que League esté cerrado y vuelve a intentarlo.",
};

function send(
  endpoint: string,
  profile: string,
  token: string,
  action: "start" | "finish",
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
}: {
  profile: string;
  match: string;
}) {
  const endpoint = "/api/replay-settings/" + encodeURIComponent(match);
  const review = useRef<string | null>(null);
  const pending = useRef<AbortController | null>(null);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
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
      setBusy(false);
      setMessage("");
    }
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("pagehide", hide);
      finish();
    };
  }, [endpoint, profile]);

  async function toggle() {
    if (pending.current || currentProfileId() !== profile) return;
    const token = review.current ?? crypto.randomUUID();
    const controller = new AbortController();
    pending.current = controller;
    review.current = token;
    setBusy(true);
    setMessage("");
    reviewingReplay(true, window, token);
    try {
      const { status } = await send(
        endpoint,
        profile,
        token,
        active ? "finish" : "start",
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const prepared = status === "enabled" || status === "already";
      if (!prepared) {
        review.current = null;
        reviewingReplay(false, window, token);
      }
      setActive(prepared);
      setMessage(feedback[status]);
    } catch {
      if (controller.signal.aborted) return;
      setMessage(feedback.unavailable);
      // The response might have been lost after the host prepared the file.
      setActive(true);
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <div>
      {!active && (
        <p>
          Antes de abrir la repetición, SoloQ puede activar Replay API y
          restaurar tu ajuste al terminar.
        </p>
      )}
      <Button disabled={busy} onClick={toggle}>
        {busy
          ? "Un momento…"
          : active
            ? "Terminar revisión oficial"
            : "Preparar repetición en League"}
      </Button>
      <p role="status">{message}</p>
    </div>
  );
}
