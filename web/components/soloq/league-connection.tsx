"use client";
import { useEffect, useState } from "react";
import { Info, MonitorPlay, RefreshCw, Save } from "lucide-react";
import { api } from "@/lib/client/api";
import type { LeagueStatus } from "@/lib/domain/league";
import { Badge, Button, Field, type ViewProps } from "./shared";

export function LeagueConnection({
  data,
  reload,
  notify,
}: Pick<ViewProps, "data" | "reload" | "notify">) {
  const [status, setStatus] = useState<LeagueStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [directory, setDirectory] = useState(data.settings.league_dir || "");
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      setChecking(true);
      try {
        const next = await api<LeagueStatus>("/api/league/status", {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setStatus(next);
      } catch (error) {
        if (!controller.signal.aborted)
          setStatus({
            connected: false,
            error: { code: "unavailable", message: (error as Error).message },
          });
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }
    const refresh = () => void check();
    window.addEventListener("focus", refresh);
    const initial = setTimeout(check, 0);
    return () => {
      controller.abort();
      clearTimeout(initial);
      window.removeEventListener("focus", refresh);
    };
  }, [revision]);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await api("/api/league/settings", {
        method: "PUT",
        body: JSON.stringify({ league_dir: directory.trim() || null }),
      });
      await reload();
      setRevision((value) => value + 1);
      notify("Ubicación de League guardada para esta instalación.");
    } catch (error) {
      notify((error as Error).message, true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <div className="connection-heading">
        <div className="connection-icon blue">
          <MonitorPlay size={24} />
        </div>
        <div>
          <h3>League de este ordenador</h3>
          <p>La integración se inicia automáticamente con SoloQ Lab.</p>
        </div>
        <Badge tone={status?.connected ? "mint" : status ? "gold" : "muted"}>
          {checking
            ? "Comprobando"
            : status?.connected
              ? "LoL conectado"
              : status?.host_supported === false
                ? "Requiere Windows"
                : "LoL sin detectar"}
        </Badge>
      </div>
      {status?.error && (
        <div
          className="inline-note"
          role="status"
          aria-label="Estado de League"
        >
          <Info size={14} />
          <p>{status.error.message}</p>
        </div>
      )}
      <Button
        variant="secondary"
        loading={checking}
        onClick={() => setRevision((value) => value + 1)}
      >
        <RefreshCw size={15} />
        Comprobar cliente de League
      </Button>
      <form className="connection-form" onSubmit={save}>
        <Field
          label="Carpeta de League"
          hint="Opcional. Déjala vacía para detectar la instalación automáticamente. Se guarda para todas tus cuentas."
        >
          <input
            value={directory}
            onChange={(event) => setDirectory(event.target.value)}
            placeholder="Detección automática"
            autoComplete="off"
            maxLength={4096}
          />
        </Field>
        <Button type="submit" variant="secondary" loading={saving}>
          <Save size={15} />
          Guardar ubicación
        </Button>
      </form>
      <div className="inline-note">
        <Info size={14} />
        <p>
          Abre League hasta ver «Jugar» y la lista de amigos. Las repeticiones
          se descargan y reproducen en ese cliente.
        </p>
      </div>
    </>
  );
}
