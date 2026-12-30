"use client";
import { useEffect, useRef, useState } from "react";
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
              <ReplayThumbnail image={frame.image} />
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
}: {
  image: Extract<ReplayState["preview"], { rgba: string }>;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const bytes = Uint8ClampedArray.from(atob(image.rgba), (char) =>
      char.charCodeAt(0),
    );
    try {
      ctx.putImageData(new ImageData(bytes, image.width, image.height), 0, 0);
    } finally {
      bytes.fill(0);
    }
    return () => ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [image]);
  return (
    <canvas
      aria-label="Vista previa de la repetición"
      role="img"
      ref={ref}
      width={image.width}
      height={image.height}
      style={{ display: "block", maxWidth: "100%", height: "auto" }}
    />
  );
}
