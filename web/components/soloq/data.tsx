"use client";
import { trainingRole, roleLabel, ROLE_LABELS } from "@/lib/domain/profiles";
import { useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  FileJson,
  Info,
  KeyRound,
  Link2,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { api, downloadJson } from "@/lib/client/api";
import type { CoachingContext } from "@/lib/domain/types";
import {
  Badge,
  Button,
  date,
  Field,
  Heading,
  Panel,
  PanelTitle,
  type ViewProps,
} from "./shared";
import { CompanionSetup } from "./replay";

export function DataView({ data, reload, notify }: ViewProps) {
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState<string[]>([]);
  const [drag, setDrag] = useState(false);
  const [key, setKey] = useState("");
  const [savingKey, setSavingKey] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function importFiles(files: FileList | File[] | null) {
    if (!files?.length) return;
    setImporting(true);
    const messages: string[] = [];
    for (const file of Array.from(files)) {
      try {
        if (file.size > 25 * 1024 * 1024)
          throw new Error("El archivo supera el límite de 25 MB.");
        const content = JSON.parse(await file.text());
        if (content.player_profile && Array.isArray(content.active_goals)) {
          await api("/api/context", {
            method: "PUT",
            body: JSON.stringify(content),
          });
          messages.push(`${file.name}: contexto de coaching actualizado.`);
        } else {
          const r = await api<{
            imported: number;
            updated: number;
            excluded: number;
          }>("/api/import", { method: "POST", body: JSON.stringify(content) });
          messages.push(
            `${file.name}: ${r.imported} partidas nuevas, ${r.updated} actualizadas, ${r.excluded} excluidas.`,
          );
        }
      } catch (e) {
        messages.push(`${file.name}: ${(e as Error).message}`);
      }
    }
    try {
      await reload();
    } catch (e) {
      notify((e as Error).message, true);
    }
    setReport(messages);
    setImporting(false);
    if (input.current) input.current.value = "";
    notify("Importación terminada. Consulta el resultado de cada archivo.");
  }
  async function saveKey(e: React.FormEvent) {
    e.preventDefault();
    setSavingKey(true);
    try {
      await api("/api/settings/riot-key", {
        method: "POST",
        body: JSON.stringify({ key: key.trim() }),
      });
      setKey("");
      await reload();
      notify(
        "Clave de Riot guardada de forma cifrada. Ya puedes refrescar partidas.",
      );
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setSavingKey(false);
    }
  }
  async function saveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const context: CoachingContext = data.context || {
      schema_version: 1,
      player: {
        riot_id: data.player?.riot_id || "",
        platform: data.player?.platform || "euw1",
      },
      player_profile: {},
      active_goals: [],
      hypotheses: [],
      coaching_history: [],
      player_feedback: [],
    };
    setSavingProfile(true);
    try {
      await api("/api/context", {
        method: "PUT",
        body: JSON.stringify({
          ...context,
          player_profile: {
            ...context.player_profile,
            target_rank: String(form.get("rank")),
            primary_champion: String(form.get("champion")),
            main_role: String(form.get("role")),
            available_time: String(form.get("time")),
            learning_preferences: String(form.get("preferences")),
          },
        }),
      });
      await reload();
      notify("Perfil y preferencias de entrenamiento guardados.");
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setSavingProfile(false);
    }
  }
  const coverage = data.matches.filter((m) => m.timeline_available).length;
  return (
    <>
      <Heading
        eyebrow="UNA BASE FIABLE PARA MEJORAR"
        title="Datos y conexiones"
        description="Tus partidas, tu contexto y tus notas. Todo en el mismo lugar."
      />
      <div className="data-health">
        <div>
          <Database size={22} />
          <strong>{data.matches.length}</strong>
          <span>partidas guardadas</span>
        </div>
        <div>
          <FileJson size={22} />
          <strong>{coverage}</strong>
          <span>con timeline</span>
        </div>
        <div>
          <ShieldCheck size={22} />
          <strong>{data.annotations.length}</strong>
          <span>notas conservadas</span>
        </div>
        <div>
          <CheckCircle2 size={22} />
          <strong>
            {data.settings.riot_key_configured ? "Activa" : "Pendiente"}
          </strong>
          <span>conexión con Riot</span>
        </div>
      </div>
      <div className="detail-two-columns">
        <Panel>
          <PanelTitle
            title="Importar análisis"
            subtitle="Añade los JSON completos del analizador y conserva tu trabajo."
          />
          <div
            className={`import-dropzone ${drag ? "dragging" : ""} ${importing ? "busy" : ""}`}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") input.current?.click();
            }}
            onClick={() => !importing && input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              if (!importing) void importFiles(e.dataTransfer.files);
            }}
          >
            <div className="upload-icon">
              <CloudUpload size={30} />
            </div>
            <h3>
              {importing
                ? "Procesando tus archivos…"
                : "Arrastra tus JSON aquí"}
            </h3>
            <p>O haz clic para buscar en tu ordenador</p>
            <span>
              JSON completo v3, historial o contexto · Máx. 25 MB / archivo
            </span>
            <input
              ref={input}
              type="file"
              accept=".json,application/json"
              multiple
              hidden
              onChange={(e) => void importFiles(e.target.files)}
            />
          </div>
          {report.length > 0 && (
            <div className="import-report" role="status">
              {report.map((r, i) => (
                <p key={i}>{r}</p>
              ))}
            </div>
          )}
          <div className="inline-note">
            <Info size={14} />
            <p>
              Las partidas se deduplican por ID. Las notas, objetivos y sesiones
              permanecen tras importar o refrescar. El paquete compacto para el
              coach no contiene todo el detalle de una partida.
            </p>
          </div>
        </Panel>
        <Panel>
          <PanelTitle
            title="Conexión con Riot Games"
            subtitle="Trae las últimas partidas con el botón Refrescar partidas."
            action={
              <Badge tone={data.settings.riot_key_configured ? "mint" : "gold"}>
                {data.settings.riot_key_configured
                  ? "Configurada"
                  : "Sin configurar"}
              </Badge>
            }
          />
          <div className="connection-player">
            <div className="connection-icon">
              <Link2 size={22} />
            </div>
            <div>
              <strong>
                {data.player?.riot_id || "Importa tu perfil primero"}
              </strong>
              <span>
                {data.player?.platform?.toUpperCase() || "EUW1"} · SoloQ ·{" "}
                {roleLabel(trainingRole(data.context))}
              </span>
            </div>
          </div>
          <form onSubmit={saveKey} className="form-stack">
            <Field
              label="Clave de API de Riot"
              hint="La clave se cifra en el servidor y nunca se devuelve al navegador."
            >
              <input
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                autoComplete="off"
                placeholder={
                  data.settings.riot_key_configured
                    ? "Introduce una nueva clave para reemplazarla"
                    : "RGAPI-…"
                }
                required
              />
            </Field>
            <Button loading={savingKey} type="submit" variant="secondary">
              <LockKeyhole size={15} />
              {data.settings.riot_key_configured
                ? "Actualizar clave"
                : "Guardar clave de Riot"}
            </Button>
          </form>
          {data.settings.riot_key_updated_at && (
            <p className="settings-footnote">
              Última actualización: {date(data.settings.riot_key_updated_at)}
            </p>
          )}
          <div className="inline-note">
            <KeyRound size={14} />
            <p>
              Las claves personales de desarrollo pueden caducar. Si Riot
              rechaza una actualización, renueva la clave en el portal de
              desarrolladores e introdúcela aquí.
            </p>
          </div>
          <a
            href="https://developer.riotgames.com/"
            target="_blank"
            rel="noreferrer"
            className="text-link"
          >
            Abrir portal de Riot
            <RefreshCw size={13} />
          </a>
        </Panel>
      </div>
      <Panel>
        <PanelTitle
          title="Repeticiones en tu ordenador"
          subtitle="Conecta la aplicación con el cliente local de League of Legends."
        />
        <CompanionSetup notify={notify} />
      </Panel>
      <div className="detail-two-columns">
        <Panel>
          <PanelTitle
            title="Tu perfil de entrenamiento"
            subtitle="Lo que quieres conseguir y cómo prefieres aprender."
          />
          <form onSubmit={saveProfile} className="form-stack">
            <Field label="Rol de entrenamiento">
              <select name="role" defaultValue={trainingRole(data.context)}>
                {Object.entries(ROLE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="form-columns">
              <Field label="Rango objetivo">
                <input
                  name="rank"
                  defaultValue={data.context?.player_profile.target_rank || ""}
                  placeholder="Master"
                />
              </Field>
              <Field label="Campeón principal">
                <input
                  name="champion"
                  defaultValue={
                    data.context?.player_profile.primary_champion || ""
                  }
                  placeholder="Xayah"
                />
              </Field>
            </div>
            <Field label="Tiempo disponible">
              <input
                name="time"
                defaultValue={String(
                  data.context?.player_profile.available_time || "",
                )}
                placeholder="Ej. 5 partidas y una revisión cada semana"
              />
            </Field>
            <Field label="Cómo te ayuda más el coaching">
              <textarea
                name="preferences"
                rows={3}
                defaultValue={String(
                  data.context?.player_profile.learning_preferences || "",
                )}
                placeholder="Ej. Un ejercicio concreto, ejemplos con timestamps y preguntas para revisar el VOD."
              />
            </Field>
            <Button variant="secondary" type="submit" loading={savingProfile}>
              <Check size={15} />
              Guardar perfil
            </Button>
          </form>
        </Panel>
        <Panel>
          <PanelTitle
            title="Transparencia y respaldo"
            subtitle="Explora qué conservamos y llévate tu trabajo."
          />
          <div className="sample-detail">
            <div>
              <span>Perfil</span>
              <strong>{data.player?.riot_id || "—"}</strong>
            </div>
            <div>
              <span>Partidas elegibles para coaching</span>
              <strong>
                {
                  data.matches.filter(
                    (m) => m.data_quality.eligible_for_coaching,
                  ).length
                }
              </strong>
            </div>
            <div>
              <span>Excluidas del análisis de coaching</span>
              <strong>
                {
                  data.matches.filter(
                    (m) => !m.data_quality.eligible_for_coaching,
                  ).length
                }
              </strong>
            </div>
            <div>
              <span>Objetivos conservados</span>
              <strong>{data.context?.active_goals.length || 0}</strong>
            </div>
            <div>
              <span>Sesiones guardadas</span>
              <strong>{data.sessions.length}</strong>
            </div>
          </div>
          <div className="backup-actions">
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  downloadJson(
                    "soloq-lab-respaldo-completo.json",
                    await api("/api/export"),
                  );
                  notify(
                    "Respaldo completo descargado. Puedes restaurarlo desde Importar análisis.",
                  );
                } catch (e) {
                  notify((e as Error).message, true);
                }
              }}
            >
              <Download size={15} />
              Respaldo completo
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                downloadJson("soloq-contexto-coaching.json", data.context)
              }
              disabled={!data.context}
            >
              <Download size={15} />
              Exportar contexto
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                downloadJson("soloq-notas-sesiones.json", {
                  annotations: data.annotations,
                  sessions: data.sessions,
                })
              }
            >
              <Download size={15} />
              Exportar notas y sesiones
            </Button>
          </div>
          <p className="muted">
            Cada detalle de partida permite descargar su JSON original. Los
            respaldos de notas y sesiones se exportan para tu archivo personal.
          </p>
        </Panel>
      </div>
    </>
  );
}
