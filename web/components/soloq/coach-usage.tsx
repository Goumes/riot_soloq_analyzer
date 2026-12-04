"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Clock3, RefreshCw } from "lucide-react";
import { api } from "@/lib/client/api";
import {
  usageWindowLabel,
  type CoachUsage,
  type UsageWindow,
} from "@/lib/domain/usage";
import { Button } from "./shared";

const percentage = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
function localDate(value: string) {
  return new Date(value).toLocaleString("es-ES", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function WindowMeter({
  window,
  secondary = false,
}: {
  window: UsageWindow;
  secondary?: boolean;
}) {
  const label = usageWindowLabel(window.window_minutes, secondary);
  const remaining = window.remaining_percent;
  return (
    <div
      className={`coach-usage-window ${remaining === 0 ? "is-exhausted" : ""}`}
    >
      <div className="coach-usage-window-top">
        <span>{label}</span>
        <strong>
          {remaining === null
            ? "No disponible"
            : `${percentage.format(remaining)} % restante`}
        </strong>
      </div>
      {remaining !== null && (
        <progress
          value={remaining}
          max={100}
          aria-label={`Uso restante · ${label}`}
        />
      )}
      <small>
        <Clock3 size={11} />
        {window.resets_at ? (
          <>
            Reinicio indicado:{" "}
            <time dateTime={window.resets_at}>
              {localDate(window.resets_at)}
            </time>
          </>
        ) : (
          "Reinicio no informado"
        )}
      </small>
    </div>
  );
}

/** Subscription entitlements are fetched on their own cadence, never on chat polling. */
export function CoachUsageMeter({
  authenticated,
  refreshRevision,
  selectedModel,
}: {
  authenticated: boolean;
  refreshRevision: number;
  selectedModel?: string;
}) {
  const [usage, setUsage] = useState<CoachUsage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);

  const read = useCallback(
    async (force = false) => {
      if (!authenticated) {
        setLoading(false);
        setError("");
        return;
      }
      if (pending.current) return;
      pending.current = true;
      const abort = new AbortController();
      controller.current = abort;
      const current = generation.current;
      setLoading(true);
      try {
        const snapshot = await api<CoachUsage>(
          `/api/coach/usage${force ? "?force=true" : ""}`,
          { signal: abort.signal },
        );
        if (current !== generation.current) return;
        setUsage(snapshot);
        setError("");
      } catch {
        if (current !== generation.current) return;
        setError("No se pudo actualizar el uso. Inténtalo de nuevo.");
        setUsage((previous) =>
          previous ? { ...previous, stale: true } : null,
        );
      } finally {
        if (controller.current === abort) {
          controller.current = null;
          pending.current = false;
        }
        if (current === generation.current) setLoading(false);
      }
    },
    [authenticated],
  );

  useEffect(() => {
    const currentGeneration = generation.current;
    const initial = setTimeout(() => void read(refreshRevision > 0), 0);
    const refresh = () => {
      if (document.visibilityState === "visible") void read();
    };
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      generation.current = currentGeneration + 1;
      controller.current?.abort();
      controller.current = null;
      pending.current = false;
    };
  }, [read, refreshRevision]);

  const visible = authenticated ? usage : null;
  const buckets = visible?.buckets ?? [];
  const hasPercent = (bucket: (typeof buckets)[number]) =>
    bucket.primary?.remaining_percent != null ||
    bucket.secondary?.remaining_percent != null;
  const compact =
    buckets.find(
      (bucket) =>
        bucket.model && bucket.model === selectedModel && hasPercent(bucket),
    ) ??
    buckets.find(
      (bucket) =>
        bucket.applies_to_coach && !bucket.model && hasPercent(bucket),
    );
  return (
    <section
      className="coach-usage-access"
      aria-label="Uso disponible para coaching"
    >
      <details className="coach-usage-disclosure">
        <summary>
          <span>Uso de la cuenta</span>
          <span className="coach-usage-preview" aria-live="polite">
            {visible?.ordinary_usage_allowed === false ? (
              <strong className="gold">Uso bloqueado</strong>
            ) : compact ? (
              <>
                <span>Restante</span>
                {[compact.primary, compact.secondary].map((window, index) =>
                  window?.remaining_percent != null ? (
                    <span className="coach-usage-preview-window" key={index}>
                      {usageWindowLabel(window.window_minutes, index === 1)}
                      <strong
                        className={
                          window.remaining_percent === 0 ? "red" : "mint"
                        }
                      >
                        {percentage.format(window.remaining_percent)} %
                      </strong>
                    </span>
                  ) : null,
                )}
              </>
            ) : (
              <span>
                {loading || (!visible && !error)
                  ? "Consultando…"
                  : error
                    ? "Error de lectura"
                    : "Uso sin informar"}
              </span>
            )}
            {visible?.stale && <span className="gold">Lectura anterior</span>}
          </span>
          <ChevronDown size={14} aria-hidden="true" />
        </summary>
        <div className="coach-usage">
          <div className="coach-usage-header">
            <div>
              <h2>Uso disponible para coaching</h2>
              <p>
                Límites compartidos con Codex y ChatGPT Work. No representan el
                uso global de todos los modelos de ChatGPT.
              </p>
            </div>
            <Button
              variant="secondary"
              loading={loading}
              disabled={!authenticated}
              type="button"
              onClick={() => void read(true)}
              aria-label="Actualizar uso disponible"
            >
              <RefreshCw size={13} />
              Actualizar
            </Button>
          </div>
          {visible?.ordinary_usage_allowed === false && (
            <p className="coach-usage-notice" role="status">
              El proveedor indica que el uso incluido está bloqueado. Los
              porcentajes por sí solos no confirman que puedas iniciar otro
              turno.
            </p>
          )}
          {!!visible?.buckets.length && (
            <div className="coach-usage-buckets">
              {visible.buckets.map((bucket, index) => (
                <div key={bucket.id} className="coach-usage-bucket">
                  <h3>
                    {bucket.name}
                    {visible.buckets.length > 1 ? ` · Cupo ${index + 1}` : ""}
                  </h3>
                  {bucket.model && bucket.model === selectedModel ? (
                    <p className="coach-usage-separate">Modelo seleccionado</p>
                  ) : (
                    bucket.applies_to_coach === null && (
                      <p className="coach-usage-separate">
                        {bucket.model
                          ? "Cupo de otro modelo de la cuenta."
                          : "Cupo separado sin modelo indicado por el proveedor."}
                      </p>
                    )
                  )}
                  <div className="coach-usage-windows">
                    {bucket.primary && <WindowMeter window={bucket.primary} />}
                    {bucket.secondary && (
                      <WindowMeter window={bucket.secondary} secondary />
                    )}
                  </div>
                  {bucket.individual_limit && (
                    <div className="coach-usage-individual">
                      Gasto individual:{" "}
                      {bucket.individual_limit.remaining_percent === null
                        ? "porcentaje no disponible"
                        : `${percentage.format(bucket.individual_limit.remaining_percent)} % restante`}
                      {bucket.individual_limit.resets_at && (
                        <>
                          {" "}
                          · Reinicio indicado:{" "}
                          {localDate(bucket.individual_limit.resets_at)}
                        </>
                      )}
                    </div>
                  )}
                  {bucket.spend_control_reached && (
                    <p className="coach-usage-notice">
                      Se ha alcanzado un control de gasto de esta cuenta.
                    </p>
                  )}
                  {bucket.credits?.unlimited && (
                    <p className="coach-usage-credit">
                      Créditos ilimitados informados por el proveedor; las
                      ventanas de uso se muestran por separado.
                    </p>
                  )}
                  {bucket.credits?.has_credits && !bucket.credits.unlimited && (
                    <p className="coach-usage-credit">
                      Créditos adicionales disponibles. No equivalen a un
                      porcentaje de uso.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
          {(!visible || !visible.buckets.length) && (
            <p className="coach-usage-empty" role="status">
              {!authenticated || visible?.status === "auth_required"
                ? "Conecta tu cuenta de ChatGPT para consultar el uso disponible."
                : loading
                  ? "Consultando los límites de tu cuenta…"
                  : "El proveedor no ha informado de límites de uso para esta cuenta."}
            </p>
          )}
          <div className="coach-usage-freshness" aria-live="polite">
            {visible?.fetched_at && (
              <span>
                {visible.stale ? "Última lectura disponible" : "Actualizado"}:{" "}
                <time dateTime={visible.fetched_at}>
                  {localDate(visible.fetched_at)}
                </time>
              </span>
            )}
            {visible?.stale && (
              <span className="gold">
                Lectura desactualizada. Actualiza antes de planificar otra
                sesión.
              </span>
            )}
            {error && <span className="red">{error}</span>}
          </div>
        </div>
      </details>
    </section>
  );
}
