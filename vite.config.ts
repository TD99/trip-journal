import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/', name: 'Trip Journal', short_name: 'Trips', lang: 'en', categories: ['travel'], description: 'A private journal for planning a group holiday.',
        display: 'standalone', start_url: '/', background_color: '#fbe9e1', theme_color: '#fbe9e1',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallbackDenylist: [/^\/__/],
        // Photos are fetched with CORS: an opaque copy would be counted as megabytes each against the storage quota.
        runtimeCaching: [{
          urlPattern: ({ url }) => url.hostname === 'upload.wikimedia.org' || url.hostname === 'thumb.wikimedia.org',
          handler: 'CacheFirst',
          options: {
            cacheName: 'photos', fetchOptions: { mode: 'cors', credentials: 'omit' },
            expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 90, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] },
          },
        }, {
          urlPattern: ({ request }) => request.destination === 'image',
          handler: 'StaleWhileRevalidate',
          options: { cacheName: 'other-images', expiration: { maxEntries: 30, purgeOnQuotaError: true } },
        }],
      },
    }),
  ],
  server: { port: 5173 },
});
