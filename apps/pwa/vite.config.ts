import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// La versión que se muestra en Ajustes: fecha del build y, si lo arma el CI, los primeros caracteres del commit.
const version = `${new Date().toISOString().slice(0, 10)}${process.env['GITHUB_SHA'] ? `-${process.env['GITHUB_SHA'].slice(0, 7)}` : ''}`;

export default defineConfig({
  define: { __VERSION_DE_LA_APP__: JSON.stringify(version) },
  resolve: { alias: { '@light-delay/modelo': fileURLToPath(new URL('../../packages/modelo/src/index.ts', import.meta.url)) } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // la nueva versión espera: la app avisa (cartel) y recarga cuando la persona toca
      // Service worker propio (src/sw.js): precarga la app y muestra los avisos push de FCM.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      includeAssets: ['icons/icon-192.png'],
      manifest: {
        name: 'Light Delay',
        short_name: 'Light Delay',
        description: 'Manejá tu empresa en el espacio desde la Tierra.',
        lang: 'es',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
