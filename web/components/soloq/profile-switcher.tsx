"use client";
import { useState } from "react";
import { Plus, UserRound } from "lucide-react";
import { api, switchTrainingProfile } from "@/lib/client/api";
import { PLATFORMS } from "@/lib/domain/importer";
import {
  ROLE_LABELS,
  type TrainingProfile,
  type TrainingRole,
} from "@/lib/domain/profiles";
import type { AppBootstrap } from "@/lib/domain/types";
import { Button, Field, Modal } from "./shared";

export function ProfileSwitcher({ data }: { data: AppBootstrap }) {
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
  async function create(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const input: Record<string, unknown> = { label, role };
      if (editing) {
        await api(`/api/profiles/${data.active_profile_id}`, {
          method: "PATCH",
          body: JSON.stringify(input),
        });
        window.location.reload();
        return;
      }
      if (source === "json") {
        if (!file)
          throw new Error("Selecciona el JSON completo de esa cuenta.");
        if (file.size > 25 * 1024 * 1024)
          throw new Error("El archivo supera el límite de 25 MB.");
        input.document = JSON.parse(await file.text());
      } else {
        input.riot_id = riotId.trim();
        input.platform = platform;
      }
      const created = await api<TrainingProfile>("/api/profiles", {
        method: "POST",
        body: JSON.stringify(input),
      });
      switchTrainingProfile(created.id);
    } catch (cause) {
      setError((cause as Error).message);
      setSaving(false);
    }
  }
  return (
    <>
      <section
        className="training-profile-bar"
        aria-label="Cuenta y entrenamiento"
      >
        <label className="training-profile-select">
          <span>
            <UserRound size={14} /> Cuenta y entrenamiento
          </span>
          <select
            aria-label="Cambiar cuenta de entrenamiento"
            value={data.active_profile_id}
            onChange={(event) => switchTrainingProfile(event.target.value)}
          >
            {!profiles.some((p) => p.id === data.active_profile_id) && (
              <option value={data.active_profile_id}>
                Mi entrenamiento · cuenta sin configurar
              </option>
            )}
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} · {p.player?.riot_id} · {ROLE_LABELS[p.role]}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="secondary"
          onClick={() => {
            setEditing(false);
            setLabel("");
            setRole("MIDDLE");
            setOpen(true);
            setError("");
          }}
        >
          <Plus size={15} /> Añadir cuenta
        </Button>
        {active && (
          <Button
            variant="secondary"
            onClick={() => {
              setEditing(true);
              setLabel(active.label);
              setRole(active.role);
              setOpen(true);
              setError("");
            }}
          >
            Editar entrenamiento
          </Button>
        )}
      </section>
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
                    {!data.settings.riot_key_configured && (
                      <p className="gold">
                        Configura tu clave de Riot en Datos y conexiones para
                        buscar una cuenta, o utiliza un JSON.
                      </p>
                    )}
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
