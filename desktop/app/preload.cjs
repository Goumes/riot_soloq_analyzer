const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld(
  "soloqDesktop",
  Object.freeze({
    info: () => ipcRenderer.invoke("desktop:info"),
    saveRiotKey: (key) => ipcRenderer.invoke("desktop:riot-key", key),
    importInstallation: () => ipcRenderer.invoke("desktop:import"),
    openDataFolder: () => ipcRenderer.invoke("desktop:data-folder"),
    openReleases: () => ipcRenderer.invoke("desktop:releases"),
  }),
);
