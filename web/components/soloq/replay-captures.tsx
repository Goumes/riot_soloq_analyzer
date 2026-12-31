"use client";
import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReplayState } from "@/lib/domain/replay-control";
import { Button, clock } from "./shared";

export type CaptureRequest = {
  signal: AbortSignal;
  receive: (result: ReplayState["preview"]) => void;
};
type Thumbnail = Extract<ReplayState["preview"], { rgba: string }>;
type Frame = { time: number; image: Thumbnail };

export function ReplayCaptures({
  playback,
  waiting,
  capture,
}: {
  playback: ReplayState["playback"];
  waiting: boolean;
  capture: (time: number, request: CaptureRequest) => void;
}) {
  const [frames, setFrames] = useState<Frame[]>([]);
  const [message, setMessage] = useState("");
  const [preparing, setPreparing] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const time = Math.floor(playback.time);
  const limit = frames.length >= 3;
  const duplicate = frames.some((frame) => frame.time === time);
  const blocked = limit || duplicate || !playback.paused;

  function discard() {
    pending.current?.abort();
    pending.current = null;
    setPreparing(false);
    setFrames([]);
    setMessage("");
  }

  function add() {
    if (blocked || waiting || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setPreparing(true);
    setMessage("");
    capture(time, {
      signal: controller.signal,
      receive(result) {
        if (controller.signal.aborted) return;
        pending.current = null;
        setPreparing(false);
        if (result && typeof result === "object" && "rgba" in result) {
          setFrames((old) =>
            [...old, { time, image: result }].sort((a, b) => a.time - b.time),
          );
          return;
        }
        setFrames([]);
        if (result === "moved")
          setMessage(
            "El reloj cambió. Pausa en el instante que quieres revisar.",
          );
        else if (result && typeof result === "object")
          setMessage(
            result.step === 49
              ? "No se pudo confirmar que League volviera a minimizarse (paso 49)."
              : `Windows no pudo preparar la imagen (paso ${result.step}). Puedes seguir por texto.`,
          );
        else
          setMessage(
            "No se obtuvo una imagen fiable. Puedes seguir por texto.",
          );
      },
    });
  }

  return (
    <section className="replay-captures" aria-label="Capturas locales">
      <div>
        <Button
          variant="secondary"
          disabled={blocked || waiting || preparing}
          onClick={add}
        >
          Añadir captura
        </Button>
        <span role="status">
          {preparing
            ? "Capturando…"
            : message ||
              (limit
                ? "3 de 3 · Quita una imagen para añadir otra."
                : !playback.paused
                  ? "Pausa la repetición para capturar."
                  : duplicate
                    ? "Ya tienes este instante. Pausa en otro segundo."
                    : `${frames.length} de 3 · ${clock(time)}`)}
        </span>
      </div>
      {frames.length > 0 && (
        <ul>
          {frames.map((frame) => (
            <li key={frame.time}>
              <ReplayThumbnail image={frame.image} time={frame.time} />
              <Button
                variant="ghost"
                disabled={preparing}
                onClick={() =>
                  setFrames((old) =>
                    old.filter((item) => item.time !== frame.time),
                  )
                }
              >
                Quitar {clock(frame.time)}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <small>
        Solo en este dispositivo. Enviar imágenes al Coach podría consumir más
        cuota.
      </small>
      {(frames.length > 0 || preparing) && (
        <Button variant="ghost" onClick={discard}>
          {preparing ? "Cancelar selección" : "Descartar todas"}
        </Button>
      )}
      {playback.paused && !limit && !duplicate && (
        <small>
          Si League está minimizado, SoloQ lo restaurará un momento y volverá a
          minimizarlo.
        </small>
      )}
    </section>
  );
}

function ReplayThumbnail({
  image,
  time,
}: {
  time: number;
  image: Extract<ReplayState["preview"], { rgba: string }>;
}) {
  const [expanded, setExpanded] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    // Avoid materializing an array of millions of one-character strings.
    const decoded = atob(image.rgba);
    const bytes = new Uint8ClampedArray(decoded.length);
    for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
    try {
      ctx.putImageData(new ImageData(bytes, image.width, image.height), 0, 0);
    } finally {
      bytes.fill(0);
    }
    return () => ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [image]);
  return (
    <>
      <button
        type="button"
        className="replay-zoom"
        aria-haspopup="dialog"
        aria-label={`Ampliar captura ${clock(time)}`}
        onClick={() => setExpanded(true)}
      >
        <canvas
          aria-label="Vista previa de la repetición"
          role="img"
          ref={ref}
          width={image.width}
          height={image.height}
        />
        <span>Ampliar · {clock(time)}</span>
      </button>
      {expanded && (
        <ReplayViewer
          source={ref}
          time={time}
          onClose={() => setExpanded(false)}
        />
      )}
    </>
  );
}

function ReplayViewer({
  source,
  time,
  onClose,
}: {
  source: React.RefObject<HTMLCanvasElement | null>;
  time: number;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const dialog = panel.current;
    const canvas = surface.current;
    const thumbnail = source.current;
    const ctx = canvas?.getContext("2d");
    if (!dialog || !canvas || !thumbnail || !ctx) return;
    canvas.width = thumbnail.width;
    canvas.height = thumbnail.height;
    ctx.drawImage(thumbnail, 0, 0);
    dialog.showModal();
    return () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      dialog.close();
    };
  }, [source]);
  return (
    <dialog
      ref={panel}
      role="dialog"
      aria-modal="true"
      className="replay-viewer"
      aria-label={`Captura ${clock(time)}`}
      onCancel={onClose}
    >
      <div className="replay-viewer-bar">
        <strong>Captura · {clock(time)}</strong>
        <button type="button" onClick={onClose}>
          <X size={18} aria-hidden="true" /> Cerrar
        </button>
      </div>
      <div className="replay-viewer-stage">
        <canvas
          ref={surface}
          role="img"
          aria-label={`Repetición en ${clock(time)}`}
        />
      </div>
    </dialog>
  );
}
