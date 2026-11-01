import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from "electron";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync, writeFileSync } from "node:fs";
import { InstalledServices } from "./services.mjs";
import { importInstallation } from "./import-installation.mjs";
import {
  externalURL,
  officialLoginURL,
  RELEASES_URL,
  trustedSender,
} from "./security.mjs";

app.setName("SoloQ Lab");
app.setAppUserModelId("com.goumes.soloqlab");
const here = dirname(fileURLToPath(import.meta.url));
const smoke = process.argv.includes("--smoke-test");
const argument = (key) =>
  process.argv
    .find((value) => value.startsWith(key + "="))
    ?.slice(key.length + 1);
const userData = smoke
  ? argument("--smoke-data-dir")
  : join(app.getPath("appData"), "SoloQ Lab");
mkdirSync(userData, { recursive: true });
app.setPath("userData", userData);
let window,
  services,
  origin,
  closing = false;
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  app.on("second-instance", () => {
    window?.show();
    window?.focus();
  });
  app.on("before-quit", (event) => {
    if (closing || !services) return;
    event.preventDefault();
    if (window && !window.isDestroyed()) {
      // Let the existing unsaved-work guard veto closing before stopping APIs.
      window.close();
      return;
    }
    closing = true;
    void services.stop().finally(() => app.quit());
  });
  app.on("window-all-closed", () => app.quit());
  await app.whenReady();
  if (!smoke) {
    window = new BrowserWindow({
      title: "SoloQ Lab",
      width: 1440,
      height: 960,
      minWidth: 900,
      minHeight: 650,
      backgroundColor: "#0b131d",
      webPreferences: {
        preload: join(here, "preload.cjs"),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    await window.loadFile(join(here, "loading.html"));
  }
  const data = join(app.getPath("userData"), "storage");
  services = new InstalledServices({
    resources: process.resourcesPath,
    data,
    node: join(process.resourcesPath, "native/node/node.exe"),
    native: join(
      process.resourcesPath,
      "native/soloq-runtime/soloq-runtime.exe",
    ),
    version: app.getVersion(),
    onFailure: (role) => {
      if (!closing) {
        void dialog
          .showMessageBox(window, {
            type: "warning",
            title: "Recuperar conexión",
            message:
              "Un servicio interno no ha podido recuperarse todavía. Tus datos se conservan.",
            buttons: ["Reintentar", "Cerrar aviso"],
          })
          .then(({ response }) => {
            if (response === 0 && role)
              void services.recoverService(role, true);
          });
      }
    },
  });
  try {
    let url = await services.start();
    origin = new URL(url).origin;
    if (smoke) {
      const importSource = argument("--smoke-import-source");
      if (importSource) {
        const result = await importInstallation({
          services,
          source: importSource,
          reload: async (next) => {
            url = next;
          },
          showResult: async (options) => {
            if (options.type === "error") throw new Error(options.message);
          },
        });
        if (!result.ok) throw new Error("Falló la importación de prueba.");
      }
      const response = await fetch(url + "/api/bootstrap");
      const bootstrap = await response.json();
      if (process.argv.includes("--smoke-seed")) {
        const result = await fetch(url + "/api/workspace", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key: "coach.chatDraft",
            value: "installed-update-preserves-data",
          }),
        });
        if (!result.ok)
          throw new Error(
            "No se ha podido preparar la comprobación de actualización.",
          );
        for (const role of ["BOTTOM", "MIDDLE"]) {
          const created = await fetch(url + "/api/profiles", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              label: `Synthetic ${role}`,
              role,
              document: {
                schema_version: 3,
                player: {
                  riot_id: `Synthetic${role}#TEST`,
                  puuid: `synthetic-installed-${role}`,
                  platform: "euw1",
                },
                matches: [],
              },
            }),
          });
          if (!created.ok)
            throw new Error("No se pudieron crear las cuentas de prueba.");
        }
      }
      if (
        process.argv.includes("--smoke-expect-state") &&
        bootstrap.workspace["coach.chatDraft"] !==
          "installed-update-preserves-data"
      )
        throw new Error("La actualización no ha conservado los datos.");
      if (importSource) {
        const profiles = await (await fetch(url + "/api/profiles")).json();
        if (
          profiles.length !== 2 ||
          bootstrap.workspace["coach.chatDraft"] !==
            "installed-update-preserves-data"
        )
          throw new Error(
            "La importación no ha conservado las cuentas y borradores.",
          );
      }
      const league = await (await fetch(url + "/api/league/status")).json();
      if (league.host_supported !== true)
        throw new Error("El módulo de League no está disponible en Windows.");
      const coach = await (
        await fetch(url + "/api/coach/status", {
          signal: AbortSignal.timeout(60_000),
        })
      ).json();
      if (!coach.connected)
        throw new Error(
          "El motor de coaching incluido no ha podido iniciar su protocolo local.",
        );
      let recovered = false;
      if (process.argv.includes("--smoke-seed")) {
        if (
          coach.authenticated ||
          coach.state !== "auth_required" ||
          !coach.can_logout
        )
          throw new Error(
            "La primera conexión debe ofrecer acceso a ChatGPT dentro de la aplicación.",
          );
        const login = await (
          await fetch(url + "/api/coach/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ method: "browser" }),
          })
        ).json();
        if (!officialLoginURL(login.auth_url))
          throw new Error("No se pudo preparar el acceso oficial a ChatGPT.");
        const canceled = await fetch(url + "/api/coach/auth/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        if (!canceled.ok)
          throw new Error("No se pudo cancelar el acceso pendiente.");
        for (const role of ["coach", "web"]) {
          await services.terminate(services.persistent.get(role).child);
          if (!(await services.recoverService(role)))
            throw new Error("No se pudo recuperar el servicio interno " + role);
        }
        await services.recoverCoach();
        const refreshed = await (await fetch(url + "/api/bootstrap")).json();
        if (
          refreshed.workspace["coach.chatDraft"] !==
            "installed-update-preserves-data" ||
          services.url !== url
        )
          throw new Error(
            "La recuperación debe conservar la ventana y los borradores.",
          );
        const status = await (await fetch(url + "/api/coach/status")).json();
        if (!status.connected || status.state !== "auth_required")
          throw new Error(
            "El acceso a ChatGPT no está disponible tras recuperarse.",
          );
        recovered = true;
      }
      const report = argument("--smoke-report");
      mkdirSync(dirname(report), { recursive: true });
      writeFileSync(
        report,
        JSON.stringify({
          version: app.getVersion(),
          node: process.versions.node,
          web: true,
          league: true,
          coach: true,
          state_preserved: process.argv.includes("--smoke-expect-state"),
          import_preserved: Boolean(importSource),
          services_recovered: recovered,
        }),
      );
      await services.stop();
      closing = true;
      app.exit(0);
    } else {
      window.webContents.session.setPermissionRequestHandler(
        (_contents, _permission, callback) => callback(false),
      );
      window.webContents.setWindowOpenHandler(({ url: target }) => {
        if (externalURL(target)) void shell.openExternal(target);
        return { action: "deny" };
      });
      window.webContents.on("will-navigate", (event, target) => {
        if (new URL(target).origin !== origin) event.preventDefault();
      });
      const handle = (channel, fn) =>
        ipcMain.handle(channel, async (event, ...args) => {
          if (!trustedSender(event, window, origin))
            throw new Error("Solicitud no autorizada.");
          try {
            return await fn(...args);
          } catch (error) {
            throw new Error(error.message);
          }
        });
      handle("desktop:info", () => ({ version: app.getVersion() }));
      handle("desktop:coach-recover", () => services.recoverCoach());
      handle("desktop:coach-login", async (url) => {
        if (!officialLoginURL(url))
          throw new Error("La conexión requiere una página oficial de OpenAI.");
        await shell.openExternal(url);
        return { ok: true };
      });
      handle("desktop:riot-key", async (key) => {
        await services.nativeCommand("key", [], { key });
        app.relaunch();
        app.quit();
        return { ok: true };
      });
      handle("desktop:import", async (kind = "folder") => {
        if (kind !== "folder" && kind !== "zip")
          throw new Error("Selecciona una carpeta o una copia ZIP.");
        const selected = await dialog.showOpenDialog(window, {
          title:
            kind === "zip"
              ? "Selecciona la copia ZIP privada de SoloQ Lab"
              : "Selecciona la instalación anterior de SoloQ Lab (proyecto o web)",
          properties: [kind === "zip" ? "openFile" : "openDirectory"],
          ...(kind === "zip"
            ? { filters: [{ name: "Copia ZIP", extensions: ["zip"] }] }
            : {}),
        });
        if (selected.canceled) return { canceled: true };
        try {
          return await importInstallation({
            services,
            source: selected.filePaths[0],
            reload: async (url) => {
              origin = new URL(url).origin;
              await window.loadURL(url + "/#data");
            },
            showResult: (options) => dialog.showMessageBox(window, options),
          });
        } catch (error) {
          await dialog.showMessageBox(window, {
            type: "error",
            title: "No se pudo importar la instalación",
            message: error.message,
          });
          return { ok: false };
        }
      });
      handle("desktop:data-folder", () => shell.openPath(data));
      handle("desktop:releases", () => shell.openExternal(RELEASES_URL));
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          {
            label: "SoloQ Lab",
            submenu: [
              {
                label: "Datos y conexiones",
                click: () => window.loadURL(services.url + "/#data"),
              },
              { type: "separator" },
              { role: "quit", label: "Salir" },
            ],
          },
          {
            label: "Edición",
            submenu: [
              { role: "undo" },
              { role: "redo" },
              { type: "separator" },
              { role: "cut" },
              { role: "copy" },
              { role: "paste" },
              { role: "selectAll" },
            ],
          },
          {
            label: "Ayuda",
            submenu: [
              { label: `Versión ${app.getVersion()}`, enabled: false },
              {
                label: "Cómo usar SoloQ Lab",
                click: () =>
                  dialog.showMessageBox(window, {
                    type: "info",
                    title: "SoloQ Lab",
                    message: "Tu espacio de entrenamiento",
                    detail:
                      "Datos y conexiones: configura tu clave personal de Riot o importa la carpeta de tu instalación anterior.\n\nEl menú inferior izquierdo permite añadir y cambiar cuentas. Cada entrenamiento conserva sus partidas, objetivos, notas y conversaciones.\n\nCoach de IA: inicia sesión con ChatGPT si se solicita.\n\nRepeticiones: abre League hasta ver Jugar y la lista de amigos. Las repeticiones caducadas no se pueden descargar.\n\nActualizaciones: descarga el nuevo instalador desde Ayuda. Instalarlo de nuevo conserva tus datos; se crea una copia antes de actualizar la base.\n\nTus datos y copias están disponibles en Ayuda → Abrir carpeta de datos.",
                  }),
              },
              {
                label: "Descargar una nueva versión",
                click: () => shell.openExternal(RELEASES_URL),
              },
              {
                label: "Abrir carpeta de datos",
                click: () => shell.openPath(data),
              },
            ],
          },
        ]),
      );
      await window.loadURL(url);
      window.show();
    }
  } catch (error) {
    if (!smoke)
      dialog.showErrorBox("No se pudo iniciar SoloQ Lab", error.message);
    else console.error(error.message);
    closing = true;
    await services.stop();
    app.exit(1);
  }
}
