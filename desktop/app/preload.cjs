const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld(
  "soloqDesktop",
  Object.freeze({
    info: () => ipcRenderer.invoke("desktop:info"),
    recoverCoach: () => ipcRenderer.invoke("desktop:coach-recover"),
    openCoachLogin: (url) => ipcRenderer.invoke("desktop:coach-login", url),
    saveRiotKey: (key) => ipcRenderer.invoke("desktop:riot-key", key),
    importInstallation: (kind = "folder") =>
      ipcRenderer.invoke("desktop:import", kind),
    openDataFolder: () => ipcRenderer.invoke("desktop:data-folder"),
    openReleases: () => ipcRenderer.invoke("desktop:releases"),
  }),
);
