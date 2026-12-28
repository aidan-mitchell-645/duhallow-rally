// The only things the game page can ask of the Windows app: start or stop hosting a race, and hear how it's going.
const { contextBridge, ipcRenderer } = require('electron');
if (location.protocol === 'game:') contextBridge.exposeInMainWorld('dmrHost', { start: () => ipcRenderer.invoke('host:start'), stop: () => ipcRenderer.invoke('host:stop'), on: f => { ipcRenderer.on('host:say', (e, m) => f(m)); } });
