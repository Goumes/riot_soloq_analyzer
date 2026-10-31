"use client";
import { useFormDraft } from "@/lib/client/form-drafts";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Download,
  ExternalLink,
  Info,
  MonitorPlay,
  Play,
  RefreshCw,
  Video,
} from "lucide-react";
import {
  DEFAULT_COMPANION_URL,
  companionUrlSchema,
} from "@/lib/domain/companion";
import { api } from "@/lib/client/api";
import type { JsonRecord, MatchDetail } from "@/lib/domain/types";
import {
  Badge,
  Button,
  clock,
  Field,
  Panel,
  PanelTitle,
  type ViewProps,
} from "./shared";

export const tokenKey = "soloq-companion-token";
const serverValue = () => "";
const browserOrigin = () => window.location.origin;
const storedToken = () => sessionStorage.getItem(tokenKey) || "";
function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
export async function companion<T = JsonRecord>(
  url: string,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const token = window.sessionStorage.getItem(tokenKey) || "";
  let response: Response;
  try {
    response = await fetch(`${companionUrlSchema.parse(url)}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(path === "/health" ? {} : { Authorization: `Bearer ${token}` }),
        ...init?.headers,
      },
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new Error(
      "No se pudo conectar con SoloQ Companion. Inícialo en el ordenador donde tienes League of Legends y permite el acceso a la red local en tu navegador.",
    );
  }
  let value: JsonRecord;
  try {
    value = await response.json();
  } catch {
    throw new Error("El Companion no devolvió una respuesta válida.");
  }
  if (!response.ok) {
    const detail =
      typeof value.error === "object" && value.error !== null
        ? (value.error as JsonRecord).message
        : value.error;
    throw new Error(
      String(
        detail || value.message || "El cliente no pudo completar la operación.",
      ),
    );
  }
  return value as T;
}
export function CompanionSetup({
  notify,
  url = DEFAULT_COMPANION_URL,
}: {
  notify: ViewProps["notify"];
  url?: string;
}) {
  const existingToken = useSyncExternalStore(
    subscribeToStorage,
    storedToken,
    serverValue,
  );
  const [draftToken, setToken] = useState<string | null>(null);
  const token = draftToken ?? existingToken;
  const [checking, setChecking] = useState(false);
  const [connection, setConnection] = useState<
    "unchecked" | "paired" | "ready"
  >("unchecked");
  const [clientError, setClientError] = useState("");
  const origin = useSyncExternalStore(
    subscribeToStorage,
    browserOrigin,
    serverValue,
  );
  async function test(e: React.FormEvent) {
    e.preventDefault();
    setChecking(true);
    setClientError("");
    sessionStorage.setItem(tokenKey, token.trim());
    try {
      await companion(url, "/health");
      const status = await companion(url, "/status");
      const ready = status.connected === true;
      setConnection(ready ? "ready" : "paired");
      if (ready) {
        notify("SoloQ Companion y League of Legends conectados.");
      } else {
        const error = status.error;
        const message =
          typeof error === "object" &&
          error !== null &&
          typeof (error as JsonRecord).message === "string"
            ? String((error as JsonRecord).message)
            : "El Companion está enlazado, pero no ha detectado el cliente de League of Legends en este ordenador.";
        setClientError(message);
        notify(message, true);
      }
    } catch (e) {
      setConnection("unchecked");
      notify((e as Error).message, true);
    } finally {
      setChecking(false);
    }
  }
  return (
    <>
      <div className="connection-heading">
        <div className="connection-icon blue">
          <MonitorPlay size={24} />
        </div>
        <div>
          <h3>SoloQ Companion</h3>
          <p>Descarga y abre repeticiones en tu cliente de League.</p>
        </div>
        <Badge
          tone={
            connection === "ready"
              ? "mint"
              : connection === "paired"
                ? "gold"
                : "muted"
          }
        >
          {connection === "ready"
            ? "LoL conectado"
            : connection === "paired"
              ? "LoL sin detectar"
              : "Conexión local"}
        </Badge>
      </div>
      <a
        className="text-link companion-download"
        href="/downloads/soloq-companion.zip"
        download
      >
        <Download size={14} />
        Descargar SoloQ Companion
      </a>
      <ol className="setup-steps">
        <li>
          Instala y ejecuta el Companion en el mismo ordenador que League of
          Legends.
        </li>
        <li>Abre League of Legends hasta ver «Jugar» y la lista de amigos.</li>
        <li>
          Copia aquí el token que aparece en la terminal y comprueba la
          conexión.
        </li>
      </ol>
      <div className="code-command">
        <code>
          python -m riot_companion --origin {origin || "URL_DE_ESTA_APP"}
        </code>
      </div>
      <form onSubmit={test} className="connection-form">
        <Field
          label="Token del Companion"
          hint="Se guarda solo durante esta sesión del navegador."
        >
          <input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            type="password"
            autoComplete="off"
            placeholder="Token local de conexión"
            required
          />
        </Field>
        <Button type="submit" variant="secondary" loading={checking}>
          <RefreshCw size={15} />
          Comprobar conexión
        </Button>
      </form>
      {clientError && (
        <div
          className="inline-note"
          role="status"
          aria-label="Estado de League"
        >
          <Info size={14} />
          <p>{clientError}</p>
        </div>
      )}
      <div className="inline-note">
        <Info size={14} />
        <p>
          Si LoL no se detecta, añade --league-dir seguido de la carpeta donde
          está LeagueClient.exe al comando de inicio del Companion. Este debe
          ejecutarse en el ordenador del juego. La repetición se abre en League
          y depende de su disponibilidad y parche.
        </p>
      </div>
    </>
  );
}
export function ReplayPanel({
  match,
  data,
  reload,
  notify,
  selectedTime,
}: ViewProps & { match: MatchDetail; selectedTime: number | null }) {
  const saved = data.annotations.find(
    (a) => a.match_id === match.match_id && a.vod_url,
  );
  const { draft, capture, clear } = useFormDraft(`vod:${match.match_id}`);
  const [status, setStatus] = useState<JsonRecord | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [url, setUrl] = useState(draft.vod_url ?? saved?.vod_url ?? "");
  const [localUrl, setLocalUrl] = useState("");
  const [offset, setOffset] = useState(
    Number(draft.vod_offset_seconds ?? saved?.vod_offset_seconds ?? 0),
  );
  const [saving, setSaving] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const localRef = useRef("");
  const [polling, setPolling] = useState(false);
  useEffect(() => {
    return () => {
      if (localRef.current) URL.revokeObjectURL(localRef.current);
    };
  }, []);
  async function check() {
    setBusy("status");
    setError("");
    try {
      const s = await companion(
        data.settings.companion_url,
        `/replays/${encodeURIComponent(match.match_id)}`,
      );
      setStatus(s);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  useEffect(() => {
    if (!polling) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let tries = 0;
    const tick = async () => {
      try {
        const next = await companion(
          data.settings.companion_url,
          `/replays/${encodeURIComponent(match.match_id)}`,
        );
        if (!active) return;
        setStatus(next);
        if (next.can_watch === true) {
          setPolling(false);
          notify("La repetición está descargada y lista para abrir.");
          return;
        }
        if (
          ["failed", "error", "incompatible", "unavailable"].includes(
            String(next.state).toLowerCase(),
          ) ||
          ++tries >= 90
        ) {
          setPolling(false);
          return;
        }
      } catch (e) {
        if (active) {
          setError((e as Error).message);
          setPolling(false);
        }
        return;
      }
      if (active) timer = setTimeout(tick, 2500);
    };
    timer = setTimeout(tick, 2000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [polling, match.match_id, notify, data.settings.companion_url]);
  async function action(type: "download" | "watch") {
    setBusy(type);
    setError("");
    try {
      const result = await companion(
        data.settings.companion_url,
        `/replays/${encodeURIComponent(match.match_id)}/${type}`,
        {
          method: "POST",
          body: JSON.stringify(
            type === "download" &&
              typeof match.game_version === "string" &&
              typeof match.queue_id === "number"
              ? {
                  game_version: match.game_version,
                  queue_id: match.queue_id,
                  game_end: match.game_end_timestamp,
                }
              : {},
          ),
        },
      );
      setStatus(result);
      if (type === "download") setPolling(true);
      notify(
        type === "download"
          ? "Descarga solicitada. Comprobaremos automáticamente su estado."
          : "Apertura solicitada al cliente de League of Legends.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (url) {
      try {
        const parsed = new URL(url);
        if (!["https:", "http:"].includes(parsed.protocol)) throw new Error();
      } catch {
        notify("Introduce una URL HTTP o HTTPS válida.", true);
        return;
      }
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
  const source = localUrl || url;
  const directVideo = localUrl || /\.(mp4|webm|ogg)(\?|$)/i.test(url);
  const state = String(status?.state || status?.status || "Sin comprobar");
  return (
    <>
      <div className="detail-two-columns">
        <Panel>
          <PanelTitle
            title="Repetición de League of Legends"
            subtitle="La repetición original se descarga y reproduce en el cliente."
          />
          <div className="replay-cover">
            <MonitorPlay size={42} />
            <h3>Revisa la partida desde dentro</h3>
            <p>
              Cámara libre, niebla de guerra y la información que tenías al
              decidir.
            </p>
            <Badge
              tone={state.toLowerCase().includes("ready") ? "mint" : "muted"}
            >
              {state}
            </Badge>
          </div>
          <div className="replay-actions">
            <Button
              loading={busy === "download"}
              disabled={!!busy}
              onClick={() => action("download")}
            >
              <Download size={16} />
              Descargar repetición
            </Button>
            <Button
              variant="secondary"
              loading={busy === "watch"}
              disabled={
                !!busy ||
                polling ||
                (status !== null && status.can_watch !== true)
              }
              onClick={() => action("watch")}
            >
              <Play size={16} />
              Ver en League
            </Button>
            <button
              className="icon-btn"
              aria-label="Consultar estado de repetición"
              disabled={!!busy}
              onClick={check}
            >
              <RefreshCw
                size={17}
                className={busy === "status" ? "spin" : ""}
              />
            </button>
          </div>
          {polling && (
            <p className="muted">
              Consultando descarga…{" "}
              {typeof status?.download_percent === "number"
                ? `${Math.round(status.download_percent)} %`
                : ""}
            </p>
          )}
          {status && (
            <p className="muted">
              {String(
                status.message ||
                  "La solicitud se procesa en el cliente de League. Comprueba el estado para ver su disponibilidad.",
              )}
            </p>
          )}
          {error && (
            <div className="error-box" role="alert">
              {error}
            </div>
          )}
          <div className="inline-note">
            <Info size={14} />
            <p>
              Riot limita qué partidas y parches tienen repetición disponible.
              El cliente debe estar abierto y autenticado. La app no puede
              reconstruir una repetición a partir del JSON.
            </p>
          </div>
        </Panel>
        <Panel>
          <PanelTitle
            title="Conecta tu cliente"
            subtitle="Un puente local entre tu navegador y League."
          />
          <CompanionSetup notify={notify} url={data.settings.companion_url} />
        </Panel>
      </div>
      <Panel>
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
          <label className="btn btn-secondary">
            <Video size={16} />
            Abrir vídeo local
            <input
              type="file"
              accept="video/mp4,video/webm,video/ogg"
              hidden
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
          {selectedTime !== null && (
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
        </div>
        {source && directVideo ? (
          <video
            ref={video}
            className="vod-player"
            controls
            src={source}
            preload="metadata"
          />
        ) : url ? (
          <a
            href={url}
            className="external-vod"
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink size={18} />
            Abrir VOD en su plataforma
          </a>
        ) : (
          <p className="muted">
            Los archivos MP4 y WebM se reproducen aquí. Los enlaces de otras
            plataformas se abren en una pestaña nueva. El vídeo local permanece
            en tu dispositivo.
          </p>
        )}
      </Panel>
    </>
  );
}
function FlagIcon() {
  return <Play size={14} />;
}
