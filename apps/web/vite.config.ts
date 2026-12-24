import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { SETTING_KEYS } from './src/app/settingsStorage.ts';

const apiPort = process.env.API_PORT ?? '8787';
// e2e runs its own pair on other ports (API_PORT=8788, WEB_PORT=5174) against the test DB.
const webPort = Number(process.env.WEB_PORT ?? 5173);

export default defineConfig({
  plugins: [
    react(),
    {
      // index.html reads the theme before any module loads, so it is given the key.
      name: 'tarkeeb-setting-keys',
      transformIndexHtml: (html) => html.replace('%THEME_KEY%', SETTING_KEYS.theme),
    },
  ],
  server: {
    port: webPort,
    strictPort: true,
    proxy: { '/api': `http://localhost:${apiPort}` },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test-setup.ts'],
  },
});
