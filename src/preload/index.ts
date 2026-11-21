import { contextBridge, ipcRenderer } from 'electron';

// Public API exposed safely to the renderer process
export interface OmniPulseAPI {
  ping: () => Promise<{
    status: string;
    version: string;
    platform: string;
    arch: string;
  }>;
}

const api: OmniPulseAPI = {
  ping: () => ipcRenderer.invoke('app:ping'),
};

// Expose safe API via contextBridge (isolated from Node.js internals)
contextBridge.exposeInMainWorld('api', api);
