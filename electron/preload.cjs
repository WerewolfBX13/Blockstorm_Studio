const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('blockstormDesktop', {
  saveTextureAsset: (filename, dataUrl) =>
    ipcRenderer.invoke('save-texture-asset', { filename, dataUrl }),
  getAssetsDir: () => ipcRenderer.invoke('get-assets-dir'),
  openAssetsFolder: () => ipcRenderer.invoke('open-assets-folder'),
});
