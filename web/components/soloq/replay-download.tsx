"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Info, MonitorPlay, Play, RefreshCw } from "lucide-react";
import { api } from "@/lib/client/api";
import {
  replayAvailabilitySchema,
  type ReplayAvailability,
} from "@/lib/domain/replays";
import type { JsonRecord, MatchDetail } from "@/lib/domain/types";
import { Badge, Button, Panel, PanelTitle, type ViewProps } from "./shared";

export function ReplayDownload({
  match,
  profileId,
  notify,
}: {
  match: MatchDetail;
  profileId: string;
  notify: ViewProps["notify"];
}) {
  const [status, setStatus] = useState<ReplayAvailability | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState("");
  const [cycle, setCycle] = useState(0);
  const [requested, setRequested] = useState(false);
  const downloadRequested = useRef(false);
  const activeRequest = useRef<AbortController | null>(null);
  const path = `/api/league/replays/${encodeURIComponent(match.match_id)}`;
  useEffect(() => {
    downloadRequested.current = false;
  }, [path, profileId]);
  useEffect(() => {
    const refresh = () => setCycle((value) => value + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    activeRequest.current = controller;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    let startChecks = 0;
    async function poll() {
      if (controller.signal.aborted) return;
      if (attempts === 0) {
        setStatus(null);
        setError("");
        setBusy("");
        setRequested(downloadRequested.current);
      }
      setChecking(true);
      try {
        const raw = await api<JsonRecord>(
          `${path}/availability`,
          {
            method: "POST",
            body: "{}",
            signal: controller.signal,
          },
          profileId,
        );
        if (controller.signal.aborted) return;
        const parsed = replayAvailabilitySchema.safeParse(raw);
        if (!parsed.success)
          throw new Error(
            "No se pudo confirmar la disponibilidad de la repetición. Reinicia SoloQ Lab y vuelve a comprobarlo.",
          );
        const next = parsed.data;
        setStatus(next);
        attempts++;
        const waitingForStart = downloadRequested.current && next.can_download;
        if (waitingForStart && ++startChecks >= 5)
          throw new Error(
            "League no ha confirmado el inicio de la descarga. Comprueba su historial y vuelve a consultar la disponibilidad.",
          );
        if ((next.should_poll || waitingForStart) && attempts < 90) {
          timer = setTimeout(poll, 2500);
        } else if (next.should_poll) {
          throw new Error(
            "El cliente no ha confirmado la disponibilidad a tiempo. Vuelve a comprobarla antes de descargar.",
          );
        } else {
          if (downloadRequested.current && next.can_watch)
            notify("La repetición está descargada y lista para abrir.");
          downloadRequested.current = false;
          setRequested(false);
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          setStatus(null);
          setError((cause as Error).message);
          downloadRequested.current = false;
          setRequested(false);
        }
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }
    // Defer the first request so effect cleanup also cancels Strict Mode rehearsals.
    timer = setTimeout(poll, 0);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [path, profileId, cycle, notify]);

  async function action(type: "download" | "watch") {
    if (
      busy ||
      checking ||
      requested ||
      !(type === "download" ? status?.can_download : status?.can_watch)
    )
      return;
    const signal = activeRequest.current?.signal;
    setBusy(type);
    setError("");
    try {
      await api(
        `${path}/${type}`,
        {
          method: "POST",
          body: "{}",
          signal,
        },
        profileId,
      );
      if (signal?.aborted) return;
      downloadRequested.current = type === "download";
      setRequested(type === "download");
      notify(
        type === "download"
          ? "Descarga solicitada. Esperando la confirmación de League."
          : "Apertura solicitada al cliente de League of Legends.",
      );
      setCycle((value) => value + 1);
    } catch (cause) {
      if (!signal?.aborted) {
        setStatus(null);
        setError((cause as Error).message);
      }
    } finally {
      if (!signal?.aborted) setBusy("");
    }
  }
  const waiting = checking || requested || status?.should_poll;
  return (
    <Panel>
      <PanelTitle
        title="Repetición de League of Legends"
        subtitle="Comprobamos su disponibilidad antes de solicitarla al cliente."
      />
      <div className="replay-cover">
        <MonitorPlay size={42} />
        <h3>Revisa la partida desde dentro</h3>
        <p>
          Cámara libre, niebla de guerra y la información que tenías al decidir.
        </p>
        <Badge
          tone={
            status?.can_watch || status?.can_download
              ? "mint"
              : status
                ? "gold"
                : "muted"
          }
        >
          {checking
            ? "Comprobando disponibilidad"
            : requested
              ? "Descarga solicitada"
              : status?.availability_label || "Sin comprobar"}
        </Badge>
      </div>
      <div className="replay-actions">
        <Button
          loading={busy === "download"}
          disabled={!!busy || !!waiting || status?.can_download !== true}
          onClick={() => action("download")}
        >
          <Download size={16} />
          Descargar repetición
        </Button>
        <Button
          variant="secondary"
          loading={busy === "watch"}
          disabled={!!busy || !!waiting || status?.can_watch !== true}
          onClick={() => action("watch")}
        >
          <Play size={16} />
          Ver en League
        </Button>
        <button
          className="icon-btn"
          aria-label="Consultar estado de repetición"
          disabled={!!busy || checking}
          onClick={() => setCycle((value) => value + 1)}
        >
          <RefreshCw size={17} className={checking ? "spin" : ""} />
        </button>
      </div>
      {status && (
        <div
          className="inline-note"
          role="status"
          aria-label="Disponibilidad de la repetición"
        >
          <Info size={14} />
          <p>
            {status.message}
            {typeof status.download_percent === "number" &&
            status.availability === "downloading"
              ? ` ${Math.round(status.download_percent)} %`
              : ""}
            {status.retry_after_seconds
              ? ` Reintenta en unos ${Math.ceil(status.retry_after_seconds / 60)} minutos.`
              : ""}
          </p>
        </div>
      )}
      {error && (
        <div className="error-box" role="alert">
          {error}
        </div>
      )}
      <div className="inline-note">
        <Info size={14} />
        <p>
          Las repeticiones caducan al cambiar de parche. Si Riot ya no la
          ofrece, puedes seguir usando el análisis, las notas y los VOD de esta
          partida.
        </p>
      </div>
    </Panel>
  );
}
