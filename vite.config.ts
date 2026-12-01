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
        vite: {
          build: {
            rollupOptions: {
              // Native C++ binaries and DB driver externals
              external: ['better-sqlite3', 'pg', 'pg-native', 'mysql2', 'mysql2/promise'],
            },
          },
        },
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
