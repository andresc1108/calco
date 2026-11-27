import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// La app se publica en https://andresc1108.github.io/calco/, por eso la base es /calco/.
const ahora = new Date();
const dos = (n: number) => String(n).padStart(2, '0');
const versionPruebas = `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())} ${dos(ahora.getHours())}:${dos(ahora.getMinutes())}`;

export default defineConfig({
  base: '/calco/',
  define: {
    __VERSION_PRUEBAS__: JSON.stringify(versionPruebas),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // nunca actualiza a la fuerza: avisamos y el usuario decide
      injectRegister: false, // el registro lo hacemos nosotros con useRegisterSW
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Calco (pruebas)',
        short_name: 'Calco',
        description: 'Escáner y herramientas PDF — página de pruebas de la Fase 0',
        lang: 'es',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F7F3EA',
        theme_color: '#F7F3EA',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Todo queda en caché desde la primera visita, incluidos OpenCV, qpdf y PDF.js.
        globPatterns: ['**/*.{js,mjs,css,html,wasm,png,svg,ico,bcmap,pfb,ttf,icc,webmanifest}'],
        // Workbox ignora por defecto archivos de más de 2 MB; OpenCV pesa ~10 MB.
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
  build: {
    // OpenCV (~10 MB) se carga aparte y bajo demanda; no hace falta el aviso de tamaño.
    chunkSizeWarningLimit: 2000,
  },
});
