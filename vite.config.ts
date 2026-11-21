import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron/simple';
import { fileURLToPath, URL } from 'node:url';

// Vite configuration for OmniPulse Studio
export default defineConfig({
  plugins: [
    react(),
    electron({
      main: {
        // Electron main process entry point
        entry: 'src/main/index.ts',
      },
      preload: {
        // Preload script that bridges main and renderer securely
        input: 'src/preload/index.ts',
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src/renderer', import.meta.url)),
    },
  },
  server: {
    port: 5173,
  },
});
