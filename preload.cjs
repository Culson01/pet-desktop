const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("petAPI", {
  setHitTest: (wantsPointer) => ipcRenderer.invoke("set-hit-test", wantsPointer),
  setPetBounds: (bounds) => ipcRenderer.invoke("set-pet-bounds", bounds),
  setDragging: (isDragging) => ipcRenderer.invoke("set-dragging", isDragging),
  getDisplayWorkArea: () => ipcRenderer.invoke("get-display-work-area"),
  getCursorPosition: () => ipcRenderer.invoke("get-cursor-position"),
  setWindowPosition: (position) => ipcRenderer.invoke("set-window-position", position),
  showContextMenu: (state) => ipcRenderer.invoke("show-context-menu", state),
  setPassthroughMode: (enabled) => ipcRenderer.invoke("set-passthrough-mode", enabled),
  setAlwaysOnTop: (enabled) => ipcRenderer.invoke("set-always-on-top", enabled),
  setInputMode: (enabled) => ipcRenderer.invoke("set-input-mode", enabled),
  reloadWindow: () => ipcRenderer.invoke("reload-window"),
  quitApp: () => ipcRenderer.invoke("quit-app"),
  getFestivalToday: () => ipcRenderer.invoke("festival-today"),
  onPassthroughMode: (callback) => {
    ipcRenderer.on("passthrough-mode", (_event, enabled) => callback(enabled));
  },
  onContextMenuCommand: (callback) => {
    ipcRenderer.on("context-menu-command", (_event, command) => callback(command));
  }
});
