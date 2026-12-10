import path from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const api = process.env.API_PROXY ?? 'http://localhost:3000';

export default defineConfig({
  build: {
    commonjsOptions: { include: [/shared/, /node_modules/] },
    rollupOptions: {
      // Long-lived vendor chunks: app deploys don't invalidate the cached libraries.
      output: {
        manualChunks: {
          i18n: ['i18next', 'react-i18next'],
          query: ['@tanstack/react-query', 'axios'],
          react: ['react', 'react-dom', 'react-dom/client'], // the app imports /client, which holds the renderer
        },
      },
    },
  },
  // @madlan/shared is a CommonJS workspace package; pre-bundle it like a normal dependency.
  optimizeDeps: { include: ['@madlan/shared'] },
  plugins: [react()],
  preview: { proxy: { '/api': api } },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  server: { proxy: { '/api': api } },
});
