"use client";
import { ReplayReview } from "./replay-review";
import { useFormDraft } from "@/lib/client/form-drafts";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Play, Video } from "lucide-react";
import { api } from "@/lib/client/api";
import type { MatchDetail } from "@/lib/domain/types";
import {
  Button,
  clock,
  Field,
  Panel,
  PanelTitle,
  type ViewProps,
} from "./shared";

function webVideoUrl(value: string) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
}

export function ReplayPanel({
  match,
  data,
  reload,
  notify,
  selectedTime,
  goalId,
  selectedThread,
  initialTool,
  onSelect,
  openMatch,
  navigate,
}: ViewProps & {
  goalId?: string;
  selectedThread?: string;
  initialTool?: "timeline" | "notes";
  onSelect: (time: number, threadId?: string) => void;
  match: MatchDetail;
  selectedTime: number | null;
}) {
  const saved = data.annotations.find(
    (a) => a.match_id === match.match_id && a.vod_url,
  );
  const { draft, capture, clear } = useFormDraft(`vod:${match.match_id}`);
  const [url, setUrl] = useState(draft.vod_url ?? saved?.vod_url ?? "");
  const [localUrl, setLocalUrl] = useState("");
  const [offset, setOffset] = useState(
    Number(draft.vod_offset_seconds ?? saved?.vod_offset_seconds ?? 0),
  );
  const [saving, setSaving] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const localRef = useRef("");
  useEffect(() => {
    return () => {
      if (localRef.current) URL.revokeObjectURL(localRef.current);
    };
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (url && !webVideoUrl(url)) {
      notify("Introduce una URL HTTP o HTTPS válida.", true);
      return;
    }
    setSaving(true);
    try {
      await api(saved ? `/api/annotations/${saved.id}` : "/api/annotations", {
        method: saved ? "PATCH" : "POST",
        body: JSON.stringify({
          match_id: match.match_id,
          kind: "review",
          body: saved?.body || "VOD vinculado para la revisión de la partida.",
          vod_url: url || null,
          vod_offset_seconds: offset,
        }),
      });
      await reload();
      clear();
      notify("Enlace del VOD guardado.");
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }
  const safeUrl = webVideoUrl(url);
  const source = localUrl || safeUrl;
  const directVideo = localUrl || /\.(mp4|webm|ogg)(\?|$)/i.test(url);
  return (
    <ReplayReview
      match={match}
      {...{ data, reload, openMatch, notify, navigate }}
      hasVideo={!!(source && directVideo)}
      goalId={goalId}
      selectedThread={selectedThread}
      initialTool={initialTool}
      videoOptions={
        <details>
          <summary>Grabación propia</summary>
          <PanelTitle
            title="Tu vídeo de la partida"
            subtitle="Vincula un VOD o abre un vídeo local para revisar y tomar notas."
          />
          <form onSubmit={save} onChange={capture} className="vod-form">
            <Field label="URL del VOD">
              <input
                name="vod_url"
                maxLength={2048}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                type="url"
                placeholder="https://…/partida.mp4"
              />
            </Field>
            <Field
              label="Desfase vídeo / juego (segundos)"
              hint="Tiempo del vídeo cuando empieza la partida."
            >
              <input
                name="vod_offset_seconds"
                type="number"
                value={offset}
                onChange={(e) => setOffset(Number(e.target.value))}
              />
            </Field>
            <Button loading={saving} type="submit" variant="secondary">
              Guardar VOD
            </Button>
          </form>
          <div className="vod-actions">
            <label className="btn btn-secondary local-file">
              <Video size={16} />
              Abrir vídeo local
              <input
                type="file"
                accept="video/mp4,video/webm,video/ogg"
                className="local-file-input"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (localRef.current) URL.revokeObjectURL(localRef.current);
                  const next = URL.createObjectURL(f);
                  localRef.current = next;
                  setLocalUrl(next);
                }}
              />
            </label>
          </div>
        </details>
      }
      selectedTime={selectedTime}
      onSelect={onSelect}
      readClock={() =>
        video.current ? Math.floor(video.current.currentTime - offset) : null
      }
    >
      {source && (
        <Panel className="review-video">
          {selectedTime !== null && source && directVideo && (
            <Button
              variant="ghost"
              onClick={() => {
                if (video.current)
                  video.current.currentTime = Math.max(
                    0,
                    selectedTime + offset,
                  );
              }}
            >
              <FlagIcon />
              Ir a {clock(selectedTime)}
            </Button>
          )}
          {source && directVideo ? (
            <video
              ref={video}
              className="vod-player"
              controls
              src={source}
              preload="metadata"
            />
          ) : safeUrl ? (
            <a
              href={safeUrl}
              className="external-vod"
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={18} />
              Abrir VOD en su plataforma
            </a>
          ) : null}
        </Panel>
      )}
    </ReplayReview>
  );
}
function FlagIcon() {
  return <Play size={14} />;
}
