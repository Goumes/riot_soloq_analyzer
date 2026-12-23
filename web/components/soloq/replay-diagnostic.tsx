"use client";
import { useEffect, useRef, useState } from "react";
import { api, currentProfileId } from "@/lib/client/api";
import type { ConnectionStatus } from "@/lib/domain/replay-control";
import { ReplayPreparation } from "./replay-preparation";
import { Button } from "./shared";

const messages: Record<ConnectionStatus, string> = {
  linkedTls:
    "La conexión TLS, el proceso y la versión coinciden con la apertura. League indica repetición. La partida sigue sin identificar y el control está desactivado.",
  mode: "No se pudo descartar una partida en curso o el modo espectador. El control sigue desactivado.",
  launchProcess:
    "No se pudo asociar el proceso del juego a la apertura solicitada. Cierra la repetición y vuelve a abrirla desde esta ficha.",
  changedVersion:
    "La versión del cliente de League ha cambiado desde la apertura.",
  imageMismatch:
    "El juego se ejecuta desde otra ubicación. No se pudo verificar esta instalación.",
  imageUnknown:
    "La versión instalada coincide con League, pero Windows no confirmó la ruta del proceso activo.",
  versionFormat:
    "League no proporcionó los cuatro componentes de la versión del juego.",
  versionFile: "No se pudo leer la versión del ejecutable instalado.",
  versionMismatch:
    "La versión del archivo instalado y la indicada por League son distintas.",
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
  const [preparing, setPreparing] = useState(false);
  useEffect(() => {
    function hide() {
      pending.current?.abort();
      pending.current = null;
      setMessage("");
      setPreparing(false);
      setBusy(false);
    }
    window.addEventListener("pagehide", hide);
    return () => {
      pending.current?.abort();
      window.removeEventListener("pagehide", hide);
    };
  }, []);
  function preparationChanged(value: boolean) {
    setPreparing(value);
    if (value) {
      pending.current?.abort();
      pending.current = null;
      setBusy(false);
      setMessage("");
    }
  }

  async function check() {
    if (preparing || pending.current || currentProfileId() !== profile) return;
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
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <div>
      <ReplayPreparation
        profile={profile}
        match={match}
        onPreparing={preparationChanged}
      />
      <p className="muted">
        Con el mapa visible, comprueba la conexión. Si League confirmó el inicio
        desde esta ficha, SoloQ también contrastará el modo y la versión. En los
        demás casos solo comprobará la conexión TLS.
      </p>
      <Button variant="ghost" disabled={busy || preparing} onClick={check}>
        {busy ? "Comprobando…" : "Comprobar conexión con League"}
      </Button>
      <p role="status">{message}</p>
    </div>
  );
}
