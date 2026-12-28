const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('blockstormDesktop', {
  saveTextureAsset: (filename, dataUrl) =>
    ipcRenderer.invoke('save-texture-asset', { filename, dataUrl }),
});
