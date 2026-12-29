"use client";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { api, currentProfileId } from "@/lib/client/api";
import {
  otherListenerMessage,
  type ConnectionStatus,
} from "@/lib/domain/replay-control";
import { ReplayPreparation } from "./replay-preparation";
import { Button } from "./shared";

const messages: Record<ConnectionStatus, string> = {
  listenerPresent:
    "El juego está cerrado y otro proceso ya escucha en el puerto TCP 2999. Consulta Red y Puertos de escucha en el Monitor de recursos de Windows antes de abrir la repetición.",
  noListener:
    "El juego está cerrado. Windows no detectó una escucha en 127.0.0.1:2999 en esta comprobación. Puedes abrir la repetición y comprobar de nuevo con el mapa visible.",
  gameNoListener:
    "Windows detectó el juego, pero no encontró una escucha en 127.0.0.1:2999. Si ya ves el mapa, termina la revisión y comprueba el puerto con el juego cerrado.",
  listenerUnknown:
    "Windows no pudo confirmar quién escucha en el puerto del reproductor. No se inició la conexión.",
  otherListener: otherListenerMessage,
  gameOnIpv6:
    "Otro proceso escucha en 127.0.0.1:2999. Windows detectó el juego en el mismo puerto de IPv6. SoloQ necesita la dirección IPv4 y no inició la conexión.",
  linkedTls:
    "La conexión TLS, el proceso y la versión coinciden con la apertura. League indica repetición. Esta comprobación no identifica la partida.",
  mode: "No se pudo descartar una partida en curso o el modo espectador.",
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
  connection:
    "Windows confirmó que el juego escuchaba en el puerto 2999, pero no se pudo abrir la conexión TCP.",
  owner:
    "No se pudo confirmar que la conexión siga perteneciendo al mismo proceso de League.",
  certificate: "No se pudo validar la conexión TLS con League.",
  tls: "Conexión TLS verificada. El modo y la partida siguen sin verificar.",
  unavailable: "No se pudo completar la comprobación.",
};

export function ReplayDiagnostic({
  profile,
  match,
  controls,
  fallback,
}: {
  profile: string;
  match: string;
  controls?: ReactNode;
  fallback: ReactNode;
}) {
  const [opened, setOpened] = useState(false);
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
      setOpened(false);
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
      setOpened(false);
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
        onOpened={() => setOpened(true)}
      />
      {opened && controls ? controls : fallback}
      <p className="muted">
        Con el juego cerrado puedes comprobar si otro proceso escucha en el
        puerto de la repetición. Con el mapa visible, SoloQ puede verificar TLS
        y, si League confirmó la apertura desde esta ficha, el modo y la
        versión.
      </p>
      <Button variant="ghost" disabled={busy || preparing} onClick={check}>
        {busy ? "Comprobando…" : "Comprobar conexión con League"}
      </Button>
      <p role="status">{message}</p>
    </div>
  );
}
