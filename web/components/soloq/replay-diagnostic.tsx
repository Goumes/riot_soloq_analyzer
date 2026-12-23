"use client";
import { useEffect, useRef, useState } from "react";
import { api, currentProfileId } from "@/lib/client/api";
import type { ConnectionStatus } from "@/lib/domain/replay-control";
import { ReplayPreparation } from "./replay-preparation";
import { Button } from "./shared";

const messages: Record<ConnectionStatus, string> = {
  process: "No se pudo identificar una única instancia del juego.",
  elevated: "Abre SoloQ sin permisos de administrador.",
  connection: "League no respondió en el puerto local.",
  owner:
    "No se pudo confirmar que la conexión siga perteneciendo al mismo proceso de League.",
  certificate: "No se pudo validar la conexión TLS con League.",
  tls: "Conexión TLS verificada. El modo y la partida siguen sin verificar.",
  unavailable: "No se pudo completar la comprobación.",
};

export function ReplayDiagnostic({
  profile,
  match,
}: {
  profile: string;
  match: string;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function check() {
    if (pending.current || currentProfileId() !== profile) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const { status } = await api<{ status: ConnectionStatus }>(
        "/api/replay-check/" + encodeURIComponent(match),
        { method: "POST", body: "{}", signal: controller.signal },
        profile,
      );
      if (!controller.signal.aborted && currentProfileId() === profile)
        setMessage(messages[status]);
    } catch {
      if (!controller.signal.aborted) setMessage(messages.unavailable);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <div>
      <ReplayPreparation profile={profile} match={match} />
      <p className="muted">
        Con la repetición abierta, puedes comprobar la conexión sin leer ni
        controlar la partida.
      </p>
      <Button variant="ghost" disabled={busy} onClick={check}>
        {busy ? "Comprobando…" : "Comprobar conexión con League"}
      </Button>
      <p role="status">{message}</p>
    </div>
  );
}
