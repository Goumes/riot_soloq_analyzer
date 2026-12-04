"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api, ApiError } from "@/lib/client/api";
import { mergeRankHistory } from "@/lib/domain/rank";
import type { Goal, JsonRecord } from "@/lib/domain/types";
import { Button, type ViewProps } from "./shared";
import { RankTrajectoryView } from "./rank-trajectory-view";

export function RankTrajectory({
  data,
  goal,
  navigate,
  openMatch,
  reload,
}: Pick<ViewProps, "data" | "navigate" | "openMatch" | "reload"> & {
  goal?: Goal;
}) {
  const [observations, setObservations] = useState<JsonRecord[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const history = useMemo(
    () =>
      observations?.length
        ? mergeRankHistory(data.rank_history, observations)
        : data.rank_history,
    [data.rank_history, observations],
  );

  async function capture() {
    if (request.current) return;
    const abort = new AbortController();
    request.current = abort;
    setPending(true);
    setError("");
    setSaved(false);
    try {
      const result = await api<{ rank_history: JsonRecord[] }>(
        "/api/rank/refresh",
        { method: "POST", body: "{}", signal: abort.signal },
        data.active_profile_id,
      );
      if (!abort.signal.aborted) {
        setObservations(result.rank_history);
        setSaved(true);
        await reload().catch(() => {});
      }
    } catch (cause) {
      if (abort.signal.aborted) return;
      setError(
        cause instanceof ApiError && cause.retryAfterSeconds
          ? `${cause.message} Reintenta en ${cause.retryAfterSeconds} s.`
          : cause instanceof Error
            ? cause.message
            : "No pudimos consultar el rango.",
      );
    } finally {
      if (request.current === abort) request.current = null;
      if (!abort.signal.aborted) setPending(false);
    }
  }

  return (
    <RankTrajectoryView
      history={history}
      platform={data.player?.platform}
      matches={data.matches}
      goal={goal}
      openMatch={openMatch}
      latestCapture={observations}
      action={
        data.player && data.settings.riot_key_configured ? (
          <Button
            variant="secondary"
            onClick={() => void capture()}
            loading={pending}
          >
            <RefreshCw size={15} />{" "}
            {pending ? "Consultando rango…" : "Actualizar rango"}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => navigate("data")}>
            Configurar datos de Riot
          </Button>
        )
      }
      status={
        <>
          {error && <p role="alert">{error}</p>}
          {saved && <p role="status">Observación de rango guardada.</p>}
        </>
      }
    />
  );
}
