const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("petAPI", {
  loadState: () => ipcRenderer.invoke("pet:load-state"),
  saveState: (nextState) => ipcRenderer.invoke("pet:save-state", nextState),
  dragWindow: (delta) => ipcRenderer.send("pet:drag-window", delta),
  setIgnoreMouse: (ignore) => ipcRenderer.send("pet:set-ignore-mouse", ignore),
  openUpdate: (downloadUrl) => ipcRenderer.invoke("pet:open-update", downloadUrl),
  onUpdateAvailable: (callback) => {
    ipcRenderer.on("pet:update-available", (_event, updateInfo) => callback(updateInfo));
  }
});
