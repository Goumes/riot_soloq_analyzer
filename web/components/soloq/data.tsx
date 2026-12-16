"use client";
import { useFormDraft } from "@/lib/client/form-drafts";
import { trainingRole, roleLabel, ROLE_LABELS } from "@/lib/domain/profiles";
import { MAX_BACKUP_FILE_BYTES } from "@/lib/domain/backup-limits";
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
  LogOut,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  api,
  downloadJson,
  downloadSegmentedBackup,
  flushPendingWorkspace,
  restoreSegmentedBackup,
} from "@/lib/client/api";
import type { CoachingContext } from "@/lib/domain/types";
import {
  Badge,
  Button,
  Field,
  Heading,
  Panel,
  PanelTitle,
  type ViewProps,
} from "./shared";

export function DataView({ data, reload, notify, addAccount }: ViewProps) {
  const { draft, capture, clear } = useFormDraft("training-profile");
  const [importing, setImporting] = useState(false);
  const [exportingSegmented, setExportingSegmented] = useState(false);
  const [report, setReport] = useState<
    { file: string; message: string; ok: boolean }[]
  >([]);
  const [riotChecked, setRiotChecked] = useState(false);
  const [drag, setDrag] = useState(false);
  const [checkingRiot, setCheckingRiot] = useState(false);
  const [changingRiotSession, setChangingRiotSession] = useState(false);
  const groupSession = data.settings.riot_group_session;
  const [savingProfile, setSavingProfile] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function changeRiotSession() {
    setChangingRiotSession(true);
    try {
      await api("/api/settings/riot-session", data.settings.riot_key_configured
        ? { method: "DELETE" }
        : { method: "POST", body: "{}" });
      setRiotChecked(false);
      await reload();
    } catch (error) {
      notify(error instanceof Error ? error.message : "No se pudo cambiar la sesión de SoloQ Lab.");
    } finally {
      setChangingRiotSession(false);
    }
  }
  async function importFiles(files: FileList | File[] | null) {
    if (!files?.length || importing) return;
    setImporting(true);
    const messages: typeof report = [];
    for (const file of Array.from(files)) {
      try {
        if (file.name.toLowerCase().endsWith(".soloq-backup")) {
          if (!data.settings.segmented_backup)
            throw new Error(
              "Abre esta copia desde una instalación local de SoloQ Lab.",
            );
          const result = await restoreSegmentedBackup(
            file,
            data.active_profile_id,
          );
          messages.push({
            file: file.name,
            message: `Copia restaurada. ${result.imported} partidas nuevas y ${result.updated} actualizadas.`,
            ok: true,
          });
          continue;
        }
        if (file.size > MAX_BACKUP_FILE_BYTES)
          throw new Error("El archivo supera el límite de 25 MiB.");
        const content = JSON.parse(await file.text());
        if (content.player_profile && Array.isArray(content.active_goals)) {
          await api("/api/context", {
            method: "PUT",
            body: JSON.stringify(content),
          });
          messages.push({
            file: file.name,
            message: "Contexto de coaching actualizado.",
            ok: true,
          });
        } else {
          const r = await api<{
            imported: number;
            updated: number;
            excluded: number;
          }>("/api/import", { method: "POST", body: JSON.stringify(content) });
          messages.push({
            file: file.name,
            message: `${r.imported} partidas nuevas, ${r.updated} actualizadas, ${r.excluded} excluidas.`,
            ok: true,
          });
        }
      } catch (e) {
        messages.push({
          file: file.name,
          message:
            e instanceof SyntaxError
              ? "El archivo no tiene un formato JSON válido. Utiliza una copia exportada desde SoloQ Lab o un archivo de partidas completo."
              : (e as Error).message,
          ok: false,
        });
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
    const failed = messages.filter((result) => !result.ok).length;
    notify(
      failed === messages.length
        ? "No se pudo importar ningún archivo. Revisa los errores indicados."
        : failed
          ? `Importación parcial: ${messages.length - failed} archivos importados y ${failed} con errores.`
          : "Importación terminada. Consulta el resultado de cada archivo.",
      failed > 0,
    );
  }
  async function checkRiot() {
    setCheckingRiot(true);
    try {
      await api("/api/settings/riot-check", { method: "POST", body: "{}" });
      setRiotChecked(true);
      notify("Conexión con Riot comprobada para la cuenta seleccionada.");
    } catch (cause) {
      setRiotChecked(false);
      notify((cause as Error).message, true);
    } finally {
      setCheckingRiot(false);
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
      clear();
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
        action={
          addAccount && (
            <Button variant="secondary" onClick={addAccount}>
              Añadir cuenta
            </Button>
          )
        }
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
          <span>con cronología de eventos</span>
        </div>
        <div>
          <ShieldCheck size={22} />
          <strong>{data.annotations.length}</strong>
          <span>notas conservadas</span>
        </div>
        <div>
          <CheckCircle2 size={22} />
          <strong>
            {data.settings.riot_key_configured ? (groupSession ? "Conectada" : "Guardada") : "Pendiente"}
          </strong>
          <span>{groupSession ? "sesión de sincronización" : "clave personal de Riot"}</span>
        </div>
      </div>
      <div className="detail-two-columns">
        <Panel>
          <PanelTitle
            title="Importar análisis"
            subtitle="Restaura un Respaldo completo de SoloQ Lab para continuar desde cualquier dispositivo."
          />
          <div
            className={`import-dropzone ${drag ? "dragging" : ""} ${importing ? "busy" : ""}`}
            role="button"
            tabIndex={importing ? -1 : 0}
            aria-disabled={importing}
            aria-busy={importing}
            aria-label="Seleccionar copias o archivos de análisis"
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (!importing) input.current?.click();
              }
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
                : "Arrastra tus archivos aquí"}
            </h3>
            <p>O toca para buscar en este dispositivo</p>
            <span>
              {data.settings.segmented_backup
                ? "Copias segmentadas, partidas v3 o contexto"
                : "Copia de SoloQ Lab, partidas v3 o contexto · Máx. 25 MiB por archivo"}
            </span>
            <input
              ref={input}
              type="file"
              accept={
                data.settings.segmented_backup
                  ? ".json,.soloq-backup"
                  : ".json,application/json"
              }
              multiple
              hidden
              onChange={(e) => void importFiles(e.target.files)}
            />
          </div>
          {report.length > 0 && (
            <div
              className="import-report"
              role={report.some((result) => !result.ok) ? "alert" : "status"}
            >
              {report.map((r, i) => (
                <p key={i} className={r.ok ? "mint" : "red"}>
                  <strong>
                    {r.ok ? "Importado" : "No importado"}: {r.file}
                  </strong>
                  <br />
                  {r.message}
                </p>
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
                  ? riotChecked
                    ? "Comprobada"
                    : groupSession ? "Sesión iniciada" : "Clave guardada"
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
                {data.player?.platform?.toUpperCase() || "Sin región"} · SoloQ ·{" "}
                {roleLabel(trainingRole(data.context))}
              </span>
            </div>
          </div>
          <div className="inline-note">
            <KeyRound size={14} />
            <p>
              {data.settings.riot_key_configured
                ? "La conexión con Riot se gestiona en el servidor."
                : "La conexión con Riot está pendiente. Puedes entrenar con una copia de tus partidas."}
            </p>
          </div>
          {groupSession && (
            <Button variant="secondary" loading={changingRiotSession} onClick={changeRiotSession}>
              {data.settings.riot_key_configured ? "Cerrar sesión de SoloQ Lab" : "Iniciar sesión en SoloQ Lab"}
            </Button>
          )}
          <Button
            variant="secondary"
            loading={checkingRiot}
            disabled={!data.settings.riot_key_configured || !data.player}
            onClick={checkRiot}
          >
            <RefreshCw size={15} /> Comprobar conexión con Riot
          </Button>
        </Panel>
      </div>
      <div className="detail-two-columns">
        <Panel>
          <PanelTitle
            title="Tu perfil de entrenamiento"
            subtitle="Lo que quieres conseguir y cómo prefieres aprender."
          />
          <form
            key={`${data.active_profile_id}:${JSON.stringify(data.context?.player_profile)}`}
            onSubmit={saveProfile}
            onChange={capture}
            className="form-stack"
          >
            <Field label="Rol de entrenamiento">
              <select
                name="role"
                defaultValue={draft.role ?? trainingRole(data.context)}
              >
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
                  defaultValue={
                    draft.rank ?? data.context?.player_profile.target_rank ?? ""
                  }
                  placeholder="Tu próximo objetivo de rango (opcional)"
                />
              </Field>
              <Field label="Campeón principal">
                <input
                  name="champion"
                  defaultValue={
                    draft.champion ??
                    data.context?.player_profile.primary_champion ??
                    ""
                  }
                  placeholder="Tu campeón habitual"
                />
              </Field>
            </div>
            <Field label="Tiempo disponible">
              <input
                name="time"
                defaultValue={String(
                  draft.time ??
                    data.context?.player_profile.available_time ??
                    "",
                )}
                placeholder="Ej. 5 partidas y una revisión cada semana"
              />
            </Field>
            <Field label="Cómo te ayuda más el coaching">
              <textarea
                name="preferences"
                rows={3}
                defaultValue={String(
                  draft.preferences ??
                    data.context?.player_profile.learning_preferences ??
                    "",
                )}
                placeholder="Ej. Un ejercicio concreto, ejemplos con timestamps y preguntas para revisar el VOD."
              />
            </Field>
            <Button
              variant="secondary"
              type="submit"
              loading={savingProfile}
              disabled={!data.player}
            >
              <Check size={15} />
              Guardar perfil
            </Button>
          </form>
        </Panel>
        <Panel>
          <PanelTitle
            title="Transparencia y respaldo"
            subtitle="Tu progreso se guarda en este espacio. Descarga una copia para llevártelo."
          />
          <div className="sample-detail">
            <div>
              <span>Perfil</span>
              <strong>{data.player?.riot_id || "—"}</strong>
            </div>
            <div>
              <span>Partidas que cuentan para el entrenamiento</span>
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
                    0,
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
            {data.settings.segmented_backup && (
              <Button
                variant="secondary"
                disabled={!data.player || importing || exportingSegmented}
                onClick={async () => {
                  setExportingSegmented(true);
                  try {
                    await flushPendingWorkspace();
                    await downloadSegmentedBackup(data.active_profile_id);
                    notify(
                      "Copia segmentada descargada. Puedes restaurarla desde Importar análisis.",
                    );
                  } catch (error) {
                    notify((error as Error).message, true);
                  } finally {
                    setExportingSegmented(false);
                  }
                }}
              >
                <Download size={15} />
                {exportingSegmented
                  ? "Preparando copia…"
                  : "Respaldo segmentado"}
              </Button>
            )}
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
      {data.settings.hosted && (
        <Panel>
          <PanelTitle
            title="Tu sesión web"
            subtitle="Abre SoloQ Lab con el mismo acceso desde otro dispositivo para continuar tu entrenamiento."
            action={
              <Button
                variant="secondary"
                onClick={async () => {
                  try {
                    await flushPendingWorkspace();
                    window.location.assign("/cdn-cgi/access/logout");
                  } catch {
                    notify(
                      "Guarda tus cambios antes de cerrar la sesión.",
                      true,
                    );
                  }
                }}
              >
                <LogOut size={15} /> Cerrar sesión
              </Button>
            }
          />
        </Panel>
      )}
    </>
  );
}
