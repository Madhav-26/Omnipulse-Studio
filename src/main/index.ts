import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConnectionManager } from './db/index';
import type { ConnectionConfig } from './db/types';

// Disable hardware acceleration to eliminate Windows AMD/Intel DirectX window jitter & flickering
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-gpu-compositing');

// In ES modules, __dirname must be derived from import.meta.url
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Track main window instance & connection manager
let mainWindow: BrowserWindow | null = null;
const dbManager = ConnectionManager.getInstance();

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b0f19',
    title: 'OmniPulse Studio',
    webPreferences: {
      preload: path.join(__dirname, 'index.mjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Remove default menu bar
  mainWindow.removeMenu();

  // Load dev server or built bundle
  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Register all typed IPC channels for Database Operations
function registerDatabaseIPCHandlers(): void {
  ipcMain.handle('app:ping', async () => {
    return {
      status: 'ok',
      version: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
    };
  });

  ipcMain.handle('db:test', async (_event, config: ConnectionConfig) => {
    return await dbManager.testConnection(config);
  });

  ipcMain.handle('db:connect', async (_event, config: ConnectionConfig) => {
    return await dbManager.connect(config);
  });

  ipcMain.handle('db:disconnect', async (_event, connectionId: string) => {
    return await dbManager.disconnect(connectionId);
  });

  ipcMain.handle('db:query', async (_event, { connectionId, sql, params }: { connectionId: string; sql: string; params?: unknown[] }) => {
    return await dbManager.executeQuery(connectionId, sql, params || []);
  });

  ipcMain.handle('db:schema', async (_event, connectionId: string) => {
    return await dbManager.getSchema(connectionId);
  });

  ipcMain.handle('ai:simulate', async (_event, { connectionId, sql }: { connectionId: string; sql: string }) => {
    return await dbManager.simulateMutation(connectionId, sql);
  });

  ipcMain.handle('dialog:openSqliteFile', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select SQLite Database File',
      properties: ['openFile'],
      filters: [
        { name: 'SQLite Databases', extensions: ['db', 'sqlite', 'sqlite3', 'db3'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (!res.canceled && res.filePaths.length > 0) {
      return res.filePaths[0];
    }
    return null;
  });
}

// App lifecycle
app.whenReady().then(() => {
  registerDatabaseIPCHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', async () => {
  await dbManager.shutdown();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
