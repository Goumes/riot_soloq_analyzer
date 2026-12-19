"use client";
import { profileNavigation } from "@/lib/client/history-start";
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  Check,
  ChevronDown,
  Edit3,
  LoaderCircle,
  Plus,
  UserRound,
} from "lucide-react";
import { createPortal } from "react-dom";
import {
  api,
  flushPendingWorkspace,
  switchTrainingProfile,
} from "@/lib/client/api";
import { PLATFORMS } from "@/lib/domain/importer";
import { MAX_BACKUP_FILE_BYTES } from "@/lib/domain/backup-limits";
import {
  ROLE_LABELS,
  type TrainingProfile,
  type TrainingRole,
} from "@/lib/domain/profiles";
import type { AppBootstrap } from "@/lib/domain/types";
import { Button, Field, Modal } from "./shared";

export interface ProfileSwitcherHandle {
  create: () => void;
}
export function ProfileSwitcher({
  data,
  actionRef,
  onConfigureRiot,
}: {
  data: AppBootstrap;
  actionRef?: Ref<ProfileSwitcherHandle>;
  onConfigureRiot: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const control = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [source, setSource] = useState<"riot" | "json">("riot");
  const [label, setLabel] = useState("");
  const [role, setRole] = useState<TrainingRole>("MIDDLE");
  const [riotId, setRiotId] = useState("");
  const [platform, setPlatform] = useState(data.player?.platform || "euw1");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const profiles = data.profiles || [];
  const active = profiles.find(
    (profile) => profile.id === data.active_profile_id,
  );
  useEffect(() => {
    if (!menuOpen) return;
    const outside = (event: PointerEvent) => {
      if (!control.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menuOpen]);
  async function choose(id: string) {
    if (switching || id === data.active_profile_id) {
      setMenuOpen(false);
      return;
    }
    setSwitching(true);
    setError("");
    try {
      await switchTrainingProfile(id);
    } catch (cause) {
      setError((cause as Error).message);
      setSwitching(false);
    }
  }
  function beginEdit(edit: boolean) {
    setEditing(edit);
    setLabel(edit ? active?.label || "" : "");
    setRole(edit ? active?.role || "BOTTOM" : active?.role || "MIDDLE");
    setFile(null);
    setRiotId("");
    setSource(data.settings.riot_key_configured ? "riot" : "json");
    setError("");
    setMenuOpen(false);
    setOpen(true);
  }
  useImperativeHandle(actionRef, () => ({ create: () => beginEdit(false) }));
  async function create(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await flushPendingWorkspace();
      const input: Record<string, unknown> = { label, role };
      if (editing) {
        await api(`/api/profiles/${data.active_profile_id}`, {
          method: "PATCH",
          body: JSON.stringify(input),
        });
        window.history.replaceState(
          profileNavigation(data.active_profile_id),
          "",
        );
        window.location.reload();
        return;
      }
      if (source === "json") {
        if (!file)
          throw new Error("Selecciona el JSON completo de esa cuenta.");
        if (file.size > MAX_BACKUP_FILE_BYTES)
          throw new Error("El archivo supera el límite de 25 MiB.");
        input.document = JSON.parse(await file.text());
      } else {
        input.riot_id = riotId.trim();
        input.platform = platform;
      }
      const created = await api<TrainingProfile>("/api/profiles", {
        method: "POST",
        body: JSON.stringify(input),
      });
      await switchTrainingProfile(
        created.id,
        source === "riot" ? "home" : undefined,
      );
    } catch (cause) {
      setError((cause as Error).message);
      setSaving(false);
    }
  }
  return (
    <>
      {switching &&
        createPortal(
          <div className="account-switching" role="status">
            <LoaderCircle className="spin" size={24} />
            <p>Guardando cambios y abriendo el entrenamiento…</p>
          </div>,
          document.body,
        )}
      <div className="account-control" ref={control}>
        <button
          type="button"
          ref={trigger}
          className="profile account-trigger"
          aria-label={`Cuenta activa: ${active?.label || data.player?.riot_id || "Sin configurar"}. Cambiar cuenta`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls="account-menu"
          disabled={switching}
          onClick={() => setMenuOpen((value) => !value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setMenuOpen(true);
              setTimeout(
                () =>
                  control.current
                    ?.querySelector<HTMLButtonElement>('[role="menuitemradio"]')
                    ?.focus(),
                0,
              );
            }
          }}
        >
          <span className="profile-avatar">
            {Array.from(data.player?.riot_id?.split("#")[0] || "?")
              .slice(0, 2)
              .join("")
              .toLocaleUpperCase()}
            <span />
          </span>
          <span className="account-summary">
            <strong>
              {active?.label || data.player?.riot_id || "Configurar cuenta"}
            </strong>
            <small>
              {data.player?.platform?.toUpperCase() || "Sin región"} ·{" "}
              {ROLE_LABELS[active?.role || "BOTTOM"]}
            </small>
          </span>
          <ChevronDown size={15} />
        </button>
        {menuOpen && (
          <div
            id="account-menu"
            role="menu"
            aria-label="Cuentas de entrenamiento"
            className="account-menu"
            onKeyDown={(event) => {
              const items = Array.from(
                control.current?.querySelectorAll<HTMLButtonElement>(
                  '[role^="menuitem"]:not(:disabled)',
                ) || [],
              );
              const index = items.indexOf(
                document.activeElement as HTMLButtonElement,
              );
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                setMenuOpen(false);
                trigger.current?.focus();
              } else if (
                ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
              ) {
                event.preventDefault();
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? items.length - 1
                      : (index +
                          (event.key === "ArrowDown" ? 1 : -1) +
                          items.length) %
                        items.length;
                items[next]?.focus();
              } else if (event.key === "Tab") setMenuOpen(false);
            }}
          >
            <div className="account-menu-heading">Tus cuentas</div>
            <div className="account-menu-list">
              {profiles.map((profile) => (
                <button
                  type="button"
                  key={profile.id}
                  role="menuitemradio"
                  aria-checked={profile.id === data.active_profile_id}
                  disabled={switching}
                  onClick={() => void choose(profile.id)}
                >
                  <UserRound size={15} />
                  <span>
                    <strong>{profile.label}</strong>
                    <small>
                      {profile.player?.riot_id} · {ROLE_LABELS[profile.role]}
                    </small>
                  </span>
                  {profile.id === data.active_profile_id && <Check size={14} />}
                </button>
              ))}
            </div>
            {active && (
              <button
                type="button"
                role="menuitem"
                onClick={() => beginEdit(true)}
                disabled={switching}
              >
                <Edit3 size={15} /> Editar entrenamiento
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => beginEdit(false)}
              disabled={switching}
            >
              <Plus size={15} /> Añadir cuenta
            </button>
            {error && (
              <p className="red" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
      {open && (
        <Modal
          title={
            editing ? "Editar entrenamiento" : "Añadir cuenta de entrenamiento"
          }
          onClose={() => {
            if (!saving) setOpen(false);
          }}
        >
          <form onSubmit={create} className="form-stack">
            <p>
              Cada cuenta tiene sus propias partidas, objetivos, notas y
              conversaciones con el coach.
            </p>
            <Field label="Nombre del entrenamiento">
              <input
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="Principal o práctica de mid"
                required
                maxLength={80}
              />
            </Field>
            <Field label="Rol de entrenamiento">
              <select
                value={role}
                onChange={(event) =>
                  setRole(event.target.value as TrainingRole)
                }
              >
                {Object.entries(ROLE_LABELS).map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
            {!editing && (
              <>
                <Field label="Cómo añadir la cuenta">
                  <select
                    value={source}
                    onChange={(event) =>
                      setSource(event.target.value as "riot" | "json")
                    }
                  >
                    <option value="riot">Buscar por Riot ID</option>
                    <option value="json">Importar un JSON completo</option>
                  </select>
                </Field>
                {!data.settings.riot_key_configured && (
                  <div>
                    <p>
                      Para añadir una cuenta por Riot ID, configura primero la
                      clave personal de Riot.
                    </p>
                    <button
                      className="text-link"
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setOpen(false);
                        onConfigureRiot();
                      }}
                    >
                      Configurar conexión con Riot
                    </button>
                  </div>
                )}
                {source === "riot" ? (
                  <>
                    <Field label="Riot ID">
                      <input
                        value={riotId}
                        onChange={(event) => setRiotId(event.target.value)}
                        placeholder="Nombre#TAG"
                        required
                        maxLength={150}
                      />
                    </Field>
                    <Field label="Región">
                      <select
                        value={platform}
                        onChange={(event) => setPlatform(event.target.value)}
                      >
                        {Object.keys(PLATFORMS).map((value) => (
                          <option key={value} value={value}>
                            {value.toUpperCase()}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </>
                ) : (
                  <Field label="JSON completo de la cuenta">
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={(event) =>
                        setFile(event.target.files?.[0] || null)
                      }
                      required
                    />
                  </Field>
                )}
              </>
            )}
            {error && (
              <p className="red" role="alert">
                {error}
              </p>
            )}
            <Button
              type="submit"
              loading={saving}
              disabled={
                saving ||
                (!editing &&
                  source === "riot" &&
                  !data.settings.riot_key_configured)
              }
            >
              {editing ? "Guardar entrenamiento" : "Crear entrenamiento"}
            </Button>
            <Button
              variant="secondary"
              type="button"
              disabled={saving}
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
