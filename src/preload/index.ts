import { contextBridge, ipcRenderer } from 'electron';
import type { ConnectionConfig, QueryResult, DatabaseSchema } from '../main/db/types';
import type { IPCResponse } from '../main/db';

/**
 * Public API exposed safely to the React Renderer
 * Strictly typed, zero direct Node.js socket access
 */
export interface OmniPulseAPI {
  ping: () => Promise<{
    status: string;
    version: string;
    platform: string;
    arch: string;
  }>;
  db: {
    test: (config: ConnectionConfig) => Promise<IPCResponse<void>>;
    connect: (config: ConnectionConfig) => Promise<IPCResponse<{ connectionId: string }>>;
    disconnect: (connectionId: string) => Promise<IPCResponse<void>>;
    query: (connectionId: string, sql: string, params?: unknown[]) => Promise<IPCResponse<QueryResult>>;
    getSchema: (connectionId: string) => Promise<IPCResponse<DatabaseSchema>>;
  };
  dialog: {
    openSqliteFile: () => Promise<string | null>;
  };
  ai: {
    simulate: (connectionId: string, sql: string) => Promise<IPCResponse<import('../main/db/aiSafety').MutationSimulationResult>>;
  };
}

const api: OmniPulseAPI = {
  ping: () => ipcRenderer.invoke('app:ping'),
  db: {
    test: (config: ConnectionConfig) => ipcRenderer.invoke('db:test', config),
    connect: (config: ConnectionConfig) => ipcRenderer.invoke('db:connect', config),
    disconnect: (connectionId: string) => ipcRenderer.invoke('db:disconnect', connectionId),
    query: (connectionId: string, sql: string, params?: unknown[]) =>
      ipcRenderer.invoke('db:query', { connectionId, sql, params }),
    getSchema: (connectionId: string) => ipcRenderer.invoke('db:schema', connectionId),
  },
  dialog: {
    openSqliteFile: () => ipcRenderer.invoke('dialog:openSqliteFile'),
  },
  ai: {
    simulate: (connectionId: string, sql: string) =>
      ipcRenderer.invoke('ai:simulate', { connectionId, sql }),
  },
};

// Expose safe API via contextBridge
contextBridge.exposeInMainWorld('api', api);
