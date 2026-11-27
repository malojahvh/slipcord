import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('picker', {
  sources: () => ipcRenderer.invoke('picker:sources'),
  choose: (v: { id: string; audio: boolean } | null) => ipcRenderer.send('picker:choose', v),
});
