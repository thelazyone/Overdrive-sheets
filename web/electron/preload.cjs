const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('overdriveDesktop', {
  open: () => ipcRenderer.invoke('document:open'),
  restore: () => ipcRenderer.invoke('document:restore'),
  workspace: () => ipcRenderer.invoke('workspace:read'),
  saveWorkspace: value => ipcRenderer.invoke('workspace:save', value),
  save: (text, saveAs) => ipcRenderer.invoke('document:save', text, saveAs),
  useDocument: path => ipcRenderer.invoke('document:use', path),
  pickArtwork: () => ipcRenderer.invoke('artwork:pick'),
  readArtwork: path => ipcRenderer.invoke('artwork:read', path),
  pdf: page => ipcRenderer.invoke('document:pdf', page),
  setDirty: dirty => ipcRenderer.send('document:dirty', dirty),
});
