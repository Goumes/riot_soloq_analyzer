"use client";
import { useEffect, useState } from "react";
import { Download, FolderOpen, KeyRound, PackageOpen } from "lucide-react";
import { useDesktopApplication } from "@/lib/client/desktop";
import { flushPendingWorkspace } from "@/lib/client/api";
import { Button, Field, Panel, PanelTitle, type ViewProps } from "./shared";

export function DesktopRiotKey({ notify }: Pick<ViewProps, "notify">) {
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const desktop = useDesktopApplication();
  if (!desktop) return null;
  return (
    <form
      className="connection-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
          await flushPendingWorkspace();
          await desktop.saveRiotKey(key.trim());
          setKey("");
        } catch (error) {
          notify((error as Error).message, true);
          setSaving(false);
        }
      }}
    >
      <Field
        label="Personal API Key de Riot"
        hint="Se guarda de forma privada en este ordenador. SoloQ Lab se reiniciará para aplicar el cambio."
      >
        <input
          type="password"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          autoComplete="off"
          maxLength={128}
          placeholder="Introduce tu clave personal"
        />
      </Field>
      <Button
        type="submit"
        variant="secondary"
        loading={saving}
        disabled={!key.trim()}
      >
        <KeyRound size={15} />
        Guardar clave y reiniciar
      </Button>
    </form>
  );
}
export function DesktopSettings({ notify }: Pick<ViewProps, "notify">) {
  const [version, setVersion] = useState("");
  const [importing, setImporting] = useState(false);
  const desktop = useDesktopApplication();
  useEffect(() => {
    void desktop?.info().then((info) => setVersion(info.version));
  }, [desktop]);
  if (!desktop) return null;
  const importInstallation = async (kind: "folder" | "zip") => {
    setImporting(true);
    try {
      await flushPendingWorkspace();
      await desktop.importInstallation(kind);
    } catch (error) {
      notify((error as Error).message, true);
    } finally {
      setImporting(false);
    }
  };
  return (
    <Panel>
      <PanelTitle
        title="SoloQ Lab para Windows"
        subtitle={
          version
            ? `Versión ${version}. Las actualizaciones conservan tus cuentas y entrenamientos.`
            : "Tu aplicación y tus datos en este ordenador."
        }
      />
      <div className="inline-note">
        <p>
          Importa el ZIP privado de respaldo directamente o selecciona la
          carpeta del proyecto anterior, incluida su carpeta web. Se trasladan
          todas tus cuentas, partidas y configuración. El código descargado de
          GitHub no contiene tus datos privados. La nueva instalación debe estar
          sin cuentas.
        </p>
      </div>
      <div className="connection-form">
        <Button
          variant="secondary"
          loading={importing}
          disabled={importing}
          onClick={() => void importInstallation("zip")}
        >
          <PackageOpen size={15} />
          Importar copia ZIP
        </Button>
        <Button
          variant="secondary"
          loading={importing}
          disabled={importing}
          onClick={() => void importInstallation("folder")}
        >
          <PackageOpen size={15} />
          Importar instalación anterior
        </Button>
        <Button
          variant="secondary"
          onClick={() => void desktop.openDataFolder()}
        >
          <FolderOpen size={15} />
          Abrir mis datos y copias
        </Button>
        <Button variant="secondary" onClick={() => void desktop.openReleases()}>
          <Download size={15} />
          Ver versiones para actualizar
        </Button>
      </div>
    </Panel>
  );
}
