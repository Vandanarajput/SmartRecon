import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * The dev server proxies /api to the backend.
 *
 * This keeps every request the browser makes same-origin, which means the backend needs no
 * CORS middleware and the frontend needs no knowledge of the API's host or port.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.API_TARGET || 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
